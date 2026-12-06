import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { settleStuckTransfers } from "@/lib/payments/send-transfers";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/myticket_slice1";
const ORG = "44444444-4444-4444-4444-444444444444";
const USER = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const NAME = "Example Collective A";

function localUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.replace(/^postgresql:/, "postgres:"));
    if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) return null;
    return raw;
  } catch {
    return null;
  }
}

async function reachable(databaseUrl: string): Promise<boolean> {
  const sql = postgres(databaseUrl, { max: 1, connect_timeout: 2 });
  try {
    await sql`select 1 as ok`;
    return true;
  } catch {
    return false;
  } finally {
    await sql.end({ timeout: 1 }).catch(() => undefined);
  }
}

function preprocess(name: string, source: string): string {
  if (!name.includes("20251201000006")) return source;
  return source
    .replace(/create extension if not exists pg_cron with schema extensions;/g, "select 1;")
    .replace(/do \$net\$[\s\S]*?\$net\$;/g, "select 1;");
}

async function resetAndMigrate(sql: postgres.Sql) {
  await sql.unsafe(`
    drop schema if exists public cascade;
    drop schema if exists private cascade;
    drop schema if exists auth cascade;
    drop schema if exists extensions cascade;
    create schema public;
    create schema auth;
    grant all on schema public to postgres;
    create table auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb default '{}'::jsonb,
      raw_app_meta_data jsonb default '{}'::jsonb
    );
    create or replace function auth.uid() returns uuid language sql stable as $fn$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $fn$;
    create or replace function auth.jwt() returns jsonb language sql stable as $jwt$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
    $jwt$;
  `);
  await sql.unsafe(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
    end $$;
    grant anon, authenticated, service_role to postgres;
  `);
  await installHostedPgcrypto(sql);
  const dir = path.join(process.cwd(), "supabase/migrations");
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()) {
    await sql.unsafe(preprocess(name, readFileSync(path.join(dir, name), "utf8")));
  }
}

type ReleaseResult = {
  ok?: boolean;
  error?: string;
  decision?: string;
  reason?: string;
  transfers?: number;
  already?: boolean;
};

type RefundResult = {
  ok?: boolean;
  error?: string;
  refunded_pesewas?: number;
  waiting_pesewas?: number;
  debt_pesewas?: number;
  buyer_state?: string;
};

type ApprovalResult = {
  ok?: boolean;
  error?: string;
  reason?: string;
  status?: number;
};

function pgError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("payout release", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("payout release", fn);
}

suite(() => {
  let sql: postgres.Sql;

  beforeAll(async () => {
    sql = postgres(databaseUrl!, { max: 1 });
    await resetAndMigrate(sql);
    await sql`
      insert into auth.users (id, email)
      values (${USER}::uuid, 'organiser-a@example.test')
    `;
    const [profile] = await sql<{ id: string }[]>`
      select id from public.profiles where user_id = ${USER}::uuid
    `;
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas)
      values (${ORG}::uuid, ${profile.id}::uuid, 'example-a', ${NAME}, 3000000)
    `;
    await sql`
      insert into public.organizer_members (organizer_id, profile_id, role)
      values (${ORG}::uuid, ${profile.id}::uuid, 'owner')
    `;
    await sql`
      update public.payout_release_controls
      set release_enabled = true
      where id = 1
    `;
  }, 180_000);

  afterAll(async () => {
    await sql?.end({ timeout: 2 });
  });

  async function transferCount() {
    const [row] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.payout_transfers where organizer_id = ${ORG}::uuid
    `;
    return row.n;
  }

  async function eventMoney(eventId: string): Promise<{ in_review_pesewas?: number; held_pesewas?: number }> {
    const [row] = await sql<{ money: { in_review_pesewas?: number; held_pesewas?: number } }[]>`
      select public.organizer_event_money(${eventId}::uuid) as money
    `;
    return typeof row.money === "string" ? JSON.parse(row.money) : row.money;
  }

  async function expectHeldForReview(eventId: string, face: number) {
    const before = await transferCount();
    await releaseEvent(eventId);
    const money = await eventMoney(eventId);
    expect({
      inReview: money.in_review_pesewas ?? 0,
      newTransfers: (await transferCount()) - before,
    }).toEqual({ inReview: face, newTransfers: 0 });
  }

  async function releaseEvent(eventId: string): Promise<ReleaseResult> {
    try {
      const [row] = await sql<{ result: ReleaseResult }[]>`
        select public.release_event_payout(${eventId}::uuid) as result
      `;
      return row?.result ?? { ok: false, error: "empty" };
    } catch (error) {
      return { ok: false, error: pgError(error) };
    }
  }

  async function markVerification(on: boolean) {
    if (!on) {
      await sql`delete from public.organizer_verifications where organizer_id = ${ORG}::uuid`;
      return;
    }
    await sql`
      insert into public.organizer_verifications (organizer_id, ghana_card_verified_at)
      values (${ORG}::uuid, now())
      on conflict (organizer_id) do update set ghana_card_verified_at = excluded.ghana_card_verified_at
    `;
    const cols = await sql<{ column_name: string }[]>`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'organizer_verifications'
        and column_name in ('name_matches', 'checked_by')
    `;
    const names = new Set(cols.map((column) => column.column_name));
    if (names.has("name_matches")) {
      await sql`update public.organizer_verifications set name_matches = true where organizer_id = ${ORG}::uuid`;
    }
    if (names.has("checked_by")) {
      await sql`update public.organizer_verifications set checked_by = 'Ama Reviewer' where organizer_id = ${ORG}::uuid`;
    }
  }

  async function readyEvent(options: {
    face: number;
    tickets: number;
    qr: number;
    manual?: number;
    endsHoursAgo?: number;
    startsHoursAgo?: number;
    status?: string;
    kind?: string;
    accountStatus?: string;
    accountName?: string;
    accountAgeHours?: number;
    verified?: boolean;
    nameMatches?: boolean;
    refundStatus?: string;
    dateWindow?: boolean;
    payoutMode?: string;
    debt?: boolean;
  }) {
    const [openDebt] = await sql<{ n: number }[]>`
      select private.organizer_debt_pesewas(${ORG}::uuid) as n
    `;
    if (openDebt.n > 0) {
      const [receivable] = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('organizer_debt_receivable') as id
      `;
      const [payable] = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('refunds_payable') as id
      `;
      await sql`
        select private.post_ledger_journal(
          ${`clear-ready-${crypto.randomUUID()}`},
          'debt_cleared',
          ${ORG}::uuid,
          null,
          null,
          null,
          ${sql.json([
            { account_id: payable.id, debit_pesewas: openDebt.n, credit_pesewas: 0 },
            { account_id: receivable.id, debit_pesewas: 0, credit_pesewas: openDebt.n },
          ])}
        )
      `;
    }
    await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;
    const id = crypto.randomUUID();
    const ends = options.endsHoursAgo ?? 73;
    const starts = options.startsHoursAgo ?? 240;
    const reserve = Math.floor((options.face + 99) / 100);
    const booking = reserve + 100;
    const paymentFee = 50;
    const buyerTotal = options.face + booking + paymentFee;
    await sql`
      insert into public.events (
        id, organizer_id, title, slug, status, visibility, starts_at, ends_at, payout_mode
      ) values (
        ${id}::uuid, ${ORG}::uuid, ${id}, ${id}, 'published', 'public',
        now() + interval '6 days', now() + interval '7 days', 'hold_transfer'
      )
    `;
    const tier = crypto.randomUUID();
    const unit = Math.floor(options.face / options.tickets);
    await sql`
      insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
      values (${tier}::uuid, ${id}::uuid, 'General', ${unit}, 100)
    `;
    const [order] = await sql<{ id: string }[]>`
      insert into public.orders (
        organizer_id, event_id, status, buyer_name, buyer_phone, currency,
        face_value_pesewas, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas
      ) values (
        ${ORG}::uuid, ${id}::uuid, 'paid', 'Ama Mensah', '+233240000099', 'GHS',
        ${options.face}, ${options.face}, ${booking}, ${paymentFee}, ${buyerTotal}
      ) returning id
    `;
    await sql`
      insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
      values (${order.id}::uuid, ${tier}::uuid, ${options.tickets}, ${unit}, 1, ${options.face})
    `;
    const ticketIds: string[] = [];
    for (let i = 0; i < options.tickets; i += 1) {
      const [ticket] = await sql<{ id: string }[]>`
        insert into public.tickets (order_id, event_id, revocation)
        values (${order.id}::uuid, ${id}::uuid, 0) returning id
      `;
      ticketIds.push(ticket.id);
    }
    const reference = `mt_${id.replace(/-/g, "").slice(0, 20)}`;
    const [payment] = await sql<{ id: string }[]>`
      insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency, verified_at)
      values (${order.id}::uuid, ${ORG}::uuid, ${reference}, 'verified', ${buyerTotal}, 'GHS', now())
      returning id
    `;
    await sql`select private.ledger_post_payment_verified(${payment.id}::uuid)`;
    await sql`
      update public.events
      set status = ${options.status ?? "published"}::public.event_status,
          payout_mode = ${options.payoutMode ?? "hold_transfer"}::public.payout_mode,
          starts_at = now() - (${starts}::int * interval '1 hour'),
          ends_at = now() - (${ends}::int * interval '1 hour')
      where id = ${id}::uuid
    `;
    for (let i = 0; i < options.qr; i += 1) {
      await sql`
        insert into public.ticket_scans (ticket_id, method, admitted, counts_as_qr, client_scan_id)
        values (${ticketIds[i]}::uuid, 'qr', true, true, ${`qr-${ticketIds[i]}`})
      `;
    }
    for (let i = 0; i < (options.manual ?? 0); i += 1) {
      const ticketId = ticketIds[options.qr + i];
      await sql`
        insert into public.ticket_scans (ticket_id, method, admitted, counts_as_qr, client_scan_id)
        values (${ticketId}::uuid, 'backup', true, false, ${`manual-${ticketId}`})
      `;
    }
    await sql`delete from public.payout_accounts where organizer_id = ${ORG}::uuid`;
    await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;
    const accountId = crypto.randomUUID();
    await sql`
      insert into public.payout_accounts (
        id, organizer_id, kind, account_number, bank_code, account_name, network,
        recipient_code, test_mode, status, created_at
      ) values (
        ${accountId}::uuid, ${ORG}::uuid, ${options.kind ?? "momo"}, '0244000142', 'MTN',
        ${options.accountName ?? NAME}, 'mtn', 'RCP_test_momo', true,
        ${options.accountStatus ?? "verified"},
        now() - (${options.accountAgeHours ?? 1000}::int * interval '1 hour')
      )
    `;
    await markVerification(options.verified !== false);
    if (options.nameMatches === false) {
      await sql`
        update public.organizer_verifications
        set name_matches = false
        where organizer_id = ${ORG}::uuid
      `;
    }
    if (options.refundStatus) {
      await sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${order.id}::uuid, ${payment.id}::uuid, ${options.face}, false, 'event_cancelled', ${options.refundStatus})
      `;
    }
    if (options.dateWindow) {
      const [change] = await sql<{ id: string }[]>`
        insert into public.date_changes (event_id, window_closes_at, announced_at)
        values (${id}::uuid, now() + interval '7 days', now())
        returning id
      `;
      await sql`
        insert into public.date_change_choices (date_change_id, event_id, ticket_id, status)
        values (${change.id}::uuid, ${id}::uuid, ${ticketIds[0]}::uuid, 'pending')
      `;
    }
    if (options.debt) {
      await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    }
    return { id, orderId: order.id };
  }

  it("keeps the sales-limit clean event on its own thresholds", async () => {
    const small = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const [underFace] = await sql<{ block: string }[]>`
      select public.clean_event_block(${small.id}::uuid) as block
    `;
    expect(underFace.block).toBe("under_500");
    const fewScans = await readyEvent({ face: 60_000, tickets: 10, qr: 3 });
    const [underQr] = await sql<{ block: string }[]>`
      select public.clean_event_block(${fewScans.id}::uuid) as block
    `;
    expect(underQr.block).toBe("under_20_qr");
  });

  it("counts a released payout in the money summary", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const held = await sql<{ id: string }[]>`
      select id from public.ledger_accounts
      where kind = 'organizer_held' and event_id = ${event.id}::uuid
    `;
    const [paid] = await sql<{ id: string }[]>`
      select private.ensure_ledger_account('payouts_paid') as id
    `;
    await sql`
      select private.post_ledger_journal(
        ${`payout:${event.id}`},
        'payout_released',
        ${ORG}::uuid,
        ${event.id}::uuid,
        null,
        null,
        ${sql.json([
          { account_id: held[0].id, debit_pesewas: 40_000, credit_pesewas: 0 },
          { account_id: paid.id, debit_pesewas: 0, credit_pesewas: 40_000 },
        ])}
      )
    `;
    const [summary] = await sql<{ summary: { paid_out_pesewas: number } }[]>`
      select public.organizer_money_summary(${ORG}::uuid) as summary
    `;
    expect(summary.summary.paid_out_pesewas).toBe(40_000);
  });

  it("does not call a real payout a reconciliation mismatch", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const held = await sql<{ id: string }[]>`
      select id from public.ledger_accounts
      where kind = 'organizer_held' and event_id = ${event.id}::uuid
    `;
    const [paid] = await sql<{ id: string }[]>`
      select private.ensure_ledger_account('payouts_paid') as id
    `;
    await sql`
      select private.post_ledger_journal(
        ${`payout:${event.id}`},
        'payout_released',
        ${ORG}::uuid,
        ${event.id}::uuid,
        null,
        null,
        ${sql.json([
          { account_id: held[0].id, debit_pesewas: 40_000, credit_pesewas: 0 },
          { account_id: paid.id, debit_pesewas: 0, credit_pesewas: 40_000 },
        ])}
      )
    `;
    const [recon] = await sql<{ mismatch: boolean }[]>`
      select mismatch from private.reconcile_event_money(${event.id}::uuid)
    `;
    expect(recon.mismatch).toBe(false);
  });

  it("returns already_paid_out for a released event that has ended", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await sql`
      insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
      values (${`guard:${event.id}`}, 'payout_released', ${ORG}::uuid, ${event.id}::uuid)
    `;
    const result = await sql.begin(async (tx) => {
      await tx.unsafe(`select set_config('request.jwt.claim.sub', '${USER}', true)`);
      await tx.unsafe(`select set_config('request.jwt.claims', '{"sub":"${USER}"}', true)`);
      await tx.unsafe(`set local role authenticated`);
      const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
        select public.cancel_event(${event.id}::uuid) as result
      `;
      return row.result;
    });
    expect(result.error).toBe("already_paid_out");
  });

  it("pauses sales while an organiser debt row is open", async () => {
    const eventId = crypto.randomUUID();
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, ends_at)
      values (
        ${eventId}::uuid, ${ORG}::uuid, 'future', ${eventId}, 'published', 'public', now() + interval '7 days'
      )
    `;
    await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    const tier = crypto.randomUUID();
    await sql`
      insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
      values (${tier}::uuid, ${eventId}::uuid, 'General', 10000, 20)
    `;
    const [held] = await sql<{ create_hold: { ok?: boolean; error?: string } }[]>`
      select public.create_hold(${eventId}::uuid, ${tier}::uuid, 1, ${`debt-hold-${eventId}`}) as create_hold
    `;
    expect(held.create_hold.ok).toBe(false);
    expect(held.create_hold.error).toBe("organizer_debt");
    await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;
  });

  it("releases a small event that fails the sales-limit clean event when 30% of tickets were QR scanned", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const [block] = await sql<{ block: string }[]>`
      select public.clean_event_block(${event.id}::uuid) as block
    `;
    expect(block.block).not.toBe("ok");
    const before = await transferCount();
    const result = await releaseEvent(event.id);
    expect(result).toMatchObject({ ok: true, decision: "release", reason: "ok", transfers: 1 });
    expect(await transferCount()).toBe(before + 1);
    const [journals] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_released'
    `;
    expect(journals.n).toBe(1);
    const [audit] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log
      where action = 'payout.release' and actor_type = 'system'
    `;
    expect(audit.n).toBeGreaterThan(0);
  });

  it("sends one transfer when release runs twice", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const before = await transferCount();
    expect(await releaseEvent(event.id)).toMatchObject({ ok: true, decision: "release", transfers: 1 });
    expect(await releaseEvent(event.id)).toMatchObject({ ok: true, already: true, transfers: 0 });
    expect(await transferCount()).toBe(before + 1);
    const [journals] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_released'
    `;
    expect(journals.n).toBe(1);
  });

  it("holds the payout when QR scans are under 30% even if manual entries would pass", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 2, manual: 5 });
    const before = await transferCount();
    expect(await releaseEvent(event.id)).toMatchObject({ ok: true, decision: "review", reason: "qr_share", transfers: 0 });
    expect(await transferCount()).toBe(before);
  });

  it.each([
    ["cancelled", { status: "cancelled" }, "cancelled"],
    ["too soon", { endsHoursAgo: 1 }, "too_soon"],
    ["not ended", { endsHoursAgo: -24 }, "not_ended"],
    ["open needs_attention refund", { refundStatus: "needs_attention" }, "open_refund"],
    ["open date-change window", { dateWindow: true }, "open_date_change_window"],
    ["no Ghana Card check", { verified: false }, "no_ghana_card"],
    ["pending payout account", { accountStatus: "pending" }, "account_pending"],
    ["payout account changed inside the 72 hour window", { accountAgeHours: 100, startsHoursAgo: 240 }, "account_change_window"],
    ["name mismatch", { nameMatches: false }, "name_mismatch"],
    ["split mode", { payoutMode: "split_next_day" }, "split_disabled"],
  ] as const)("holds release for %s", async (_label, options, reason) => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, ...options });
    const before = await transferCount();
    expect(await releaseEvent(event.id)).toMatchObject({ ok: true, decision: "review", reason, transfers: 0 });
    expect(await transferCount()).toBe(before);
  });

  it("carries a payout under GH¢10", async () => {
    const event = await readyEvent({ face: 900, tickets: 1, qr: 1 });
    const before = await transferCount();
    expect(await releaseEvent(event.id)).toMatchObject({ ok: true, decision: "carry", reason: "carry", transfers: 0 });
    expect(await transferCount()).toBe(before);
  });

  it("does not send a bank transfer at GH¢1000", async () => {
    const event = await readyEvent({ face: 100_000, tickets: 1, qr: 1, kind: "bank" });
    const before = await transferCount();
    expect(await releaseEvent(event.id)).toMatchObject({
      ok: true,
      decision: "review",
      reason: "bank_minimum",
      transfers: 0,
    });
    expect(await transferCount()).toBe(before);
  });

  it("sends a bank transfer above GH¢1000 without a sales-limit clean event", async () => {
    const event = await readyEvent({ face: 100_001, tickets: 1, qr: 1, kind: "bank" });
    const [block] = await sql<{ block: string }[]>`
      select public.clean_event_block(${event.id}::uuid) as block
    `;
    expect(block.block).toBe("under_20_qr");
    expect(await releaseEvent(event.id)).toMatchObject({ ok: true, decision: "release", reason: "ok", transfers: 1 });
  });

  it("holds the payout for owner review when there is no Ghana Card row and sends no transfer", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, verified: false });
    const [row] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.organizer_verifications where organizer_id = ${ORG}::uuid
    `;
    expect(row.n).toBe(0);
    await expectHeldForReview(event.id, 40_000);
  });

  it("holds the payout for owner review when the checker did not record a name match and sends no transfer", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, nameMatches: false });
    const [check] = await sql<{ name_matches: boolean; checked_by: string }[]>`
      select name_matches, checked_by
      from public.organizer_verifications
      where organizer_id = ${ORG}::uuid
    `;
    expect(check.name_matches).toBe(false);
    expect(check.checked_by).toBeTruthy();
    await expectHeldForReview(event.id, 40_000);
  });

  // D-88 holds payouts for 24 hours after a payout-account change. D-132 lets that
  // hold release on its own only after the 24 hours, and only when the name matches
  // and nothing is flagged. The clock is payout_accounts.last_changed_at.
  it("holds the payout when an existing payout account is edited", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, accountAgeHours: 1000 });
    await sql`
      update public.payout_accounts
      set account_number = '0244000199'
      where organizer_id = ${ORG}::uuid
    `;
    const [account] = await sql<{ created_at: Date; last_changed_at: Date }[]>`
      select created_at, last_changed_at
      from public.payout_accounts
      where organizer_id = ${ORG}::uuid
    `;
    expect(new Date(account.last_changed_at).getTime()).toBeGreaterThan(new Date(account.created_at).getTime());
    await expectHeldForReview(event.id, 40_000);
  });

  it("holds the payout for owner review when the payout account was created inside the last 24 hours", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, accountAgeHours: 1 });
    const [account] = await sql<{ age_hours: number }[]>`
      select extract(epoch from (now() - created_at)) / 3600 as age_hours
      from public.payout_accounts where organizer_id = ${ORG}::uuid
    `;
    expect(Number(account.age_hours)).toBeLessThan(24);
    await expectHeldForReview(event.id, 40_000);
  });

  it.each(["recorded", "failed", "needs_attention"] as const)(
    "holds the payout through release when a refund is %s",
    async (refundStatus) => {
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, refundStatus });
      const [block] = await sql<{ block: string }[]>`
        select public.clean_event_block(${event.id}::uuid) as block
      `;
      expect(block.block).toBe("open_refund");
      await expectHeldForReview(event.id, 40_000);
    },
  );

  it("holds the payout through release when the event ended less than 72 hours ago", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, endsHoursAgo: 71 });
    const [block] = await sql<{ block: string }[]>`
      select public.clean_event_block(${event.id}::uuid) as block
    `;
    expect(block.block).toBe("too_soon");
    await expectHeldForReview(event.id, 40_000);
  });

  it("recovers an open organiser debt from the next release", async () => {
    const later = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const debt = 10_000;
    const [receivable] = await sql<{ id: string }[]>`
      select private.ensure_ledger_account('organizer_debt_receivable') as id
    `;
    const [clearing] = await sql<{ id: string }[]>`
      select private.ensure_ledger_account('buyer_payment_clearing') as id
    `;
    await sql`
      select private.post_ledger_journal(
        ${`debt-open-${later.id}`},
        'organizer_debt_opened',
        ${ORG}::uuid,
        null,
        null,
        null,
        ${sql.json([
          { account_id: receivable.id, debit_pesewas: debt, credit_pesewas: 0 },
          { account_id: clearing.id, debit_pesewas: 0, credit_pesewas: debt },
        ])}
      )
    `;
    await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    const before = await transferCount();
    await releaseEvent(later.id);
    const [credits] = await sql<{ n: number }[]>`
      select coalesce(sum(e.credit_pesewas), 0)::int as n
      from public.ledger_entries e
      join public.ledger_journals j on j.id = e.journal_id
      where j.event_id = ${later.id}::uuid and e.account_id = ${receivable.id}::uuid
    `;
    const [paidOut] = await sql<{ n: number }[]>`
      select coalesce(sum(e.credit_pesewas), 0)::int as n
      from public.ledger_entries e
      join public.ledger_journals j on j.id = e.journal_id
      join public.ledger_accounts a on a.id = e.account_id
      where j.event_id = ${later.id}::uuid and a.kind = 'payouts_paid'
    `;
    const [debts] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.organizer_debts where organizer_id = ${ORG}::uuid
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${later.id}::uuid) as held
    `;
    expect({
      debtCredit: credits.n,
      paidOut: paidOut.n,
      debtRows: debts.n,
      held: held.held,
      newTransfers: (await transferCount()) - before,
    }).toEqual({
      debtCredit: debt,
      paidOut: 40_000 - debt,
      debtRows: 0,
      held: 0,
      newTransfers: 1,
    });
  });

  it("queues one daily owner email listing transfers", async () => {
    const countMails = async () => {
      const [row] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where channel = 'email' and template_id = 'daily_transfer_list'
      `;
      return row.n;
    };
    const before = await countMails();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await sql`select public.queue_daily_transfer_email()`;
      } catch {
        // The base has no daily transfer email yet. The outbox count is the behaviour.
      }
    }
    expect((await countMails()) - before).toBe(1);
  });

  async function scheduleTransfer(reference: string, amount: number, recipient: string) {
    const [payout] = await sql<{ id: string }[]>`
      insert into public.payouts (organizer_id) values (${ORG}::uuid) returning id
    `;
    const cols = await sql<{ column_name: string }[]>`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'payout_transfers'
    `;
    const names = new Set(cols.map((column) => column.column_name));
    if (names.has("reference") && names.has("status") && names.has("amount_pesewas") && names.has("recipient_code")) {
      await sql`
        insert into public.payout_transfers (
          payout_id, organizer_id, reference, status, amount_pesewas, recipient_code
        ) values (
          ${payout.id}::uuid, ${ORG}::uuid, ${reference}, 'scheduled', ${amount}, ${recipient}
        )
      `;
      return;
    }
    await sql`
      insert into public.payout_transfers (payout_id, organizer_id)
      values (${payout.id}::uuid, ${ORG}::uuid)
    `;
  }

  it("approves a transfer that matches a scheduled payout row", async () => {
    const reference = "po-scheduled-match";
    const amount = 40_000;
    const recipient = "RCP_test_momo";
    await scheduleTransfer(reference, amount, recipient);
    let result: ApprovalResult = { ok: false, error: "not_called" };
    try {
      const [row] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(
          ${reference}, ${amount}, ${recipient}, ${ORG}::uuid
        ) as result
      `;
      result = row?.result ?? { ok: false, error: "empty" };
    } catch (error) {
      result = { ok: false, error: pgError(error) };
    }
    const [audit] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log
      where action = 'payout.transfer_approved' and actor_type = 'system' and resource = ${reference}
    `;
    expect({
      approvals: audit.n,
      ok: result.ok === true,
      status: result.status ?? 0,
      reason: result.reason ?? "",
    }).toEqual({ approvals: 1, ok: true, status: 200, reason: "approved" });
  });

  it("rejects a transfer approval that does not match a scheduled row", async () => {
    let result: ApprovalResult;
    try {
      const [row] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(
          'po-forged', 40000, 'RCP_test_momo', ${ORG}::uuid
        ) as result
      `;
      result = row?.result ?? { ok: false, error: "empty" };
    } catch (error) {
      result = { ok: false, error: pgError(error) };
    }
    expect(result).toMatchObject({ ok: false, reason: "rejected", status: 400 });
  });

  it("refunds only the covered part after release when the rest would pass GH¢2000 or the Paystack balance", async () => {
    const released = await readyEvent({ face: 250_000, tickets: 1, qr: 1 });
    const future = await readyEvent({ face: 40_000, tickets: 1, qr: 1, endsHoursAgo: -48, startsHoursAgo: -72 });
    await sql`
      insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
      values (${`released:${released.id}`}, 'payout_released', ${ORG}::uuid, ${released.id}::uuid)
    `;
    const [before] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${future.id}::uuid) as held
    `;
    let result: RefundResult;
    try {
      const [row] = await sql<{ result: RefundResult }[]>`
        select public.record_post_release_refund(${released.orderId}::uuid, 250000, 100000) as result
      `;
      result = row?.result ?? { ok: false, error: "empty" };
    } catch (error) {
      result = { ok: false, error: pgError(error) };
    }
    expect(result).toMatchObject({
      ok: true,
      refunded_pesewas: 100_000,
      waiting_pesewas: 150_000,
      debt_pesewas: 250_000,
      buyer_state: "in_progress",
    });
    const [after] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${future.id}::uuid) as held
    `;
    expect(after.held).toBe(before.held);
  });

  it("stops a post-release refund at GH¢2000 when the Paystack balance is higher", async () => {
    const released = await readyEvent({ face: 250_000, tickets: 1, qr: 1 });
    const [openDebt] = await sql<{ n: number }[]>`
      select private.organizer_debt_pesewas(${ORG}::uuid) as n
    `;
    if (openDebt.n > 0) {
      const [receivable] = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('organizer_debt_receivable') as id
      `;
      const [payable] = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('refunds_payable') as id
      `;
      await sql`
        select private.post_ledger_journal(
          ${`clear-cap-${released.id}`},
          'debt_cleared',
          ${ORG}::uuid,
          null,
          null,
          null,
          ${sql.json([
            { account_id: payable.id, debit_pesewas: openDebt.n, credit_pesewas: 0 },
            { account_id: receivable.id, debit_pesewas: 0, credit_pesewas: openDebt.n },
          ])}
        )
      `;
      await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;
    }
    await sql`
      insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
      values (${`cap:${released.id}`}, 'payout_released', ${ORG}::uuid, ${released.id}::uuid)
    `;
    let result: RefundResult;
    try {
      const [row] = await sql<{ result: RefundResult }[]>`
        select public.record_post_release_refund(${released.orderId}::uuid, 250000, 10000000) as result
      `;
      result = row?.result ?? { ok: false, error: "empty" };
    } catch (error) {
      result = { ok: false, error: pgError(error) };
    }
    expect(result).toMatchObject({
      ok: true,
      refunded_pesewas: 200_000,
      waiting_pesewas: 50_000,
      debt_pesewas: 250_000,
      buyer_state: "in_progress",
    });
  });

  async function feeDebit(eventId: string) {
    const [row] = await sql<{ n: number }[]>`
      select coalesce(sum(e.debit_pesewas), 0)::int as n
      from public.ledger_entries e
      join public.ledger_journals j on j.id = e.journal_id
      join public.ledger_accounts a on a.id = e.account_id
      where j.event_id = ${eventId}::uuid
        and a.kind = 'transfer_fee_expense'
    `;
    return row.n;
  }

  it("posts the GH¢1 MoMo transfer fee to transfer_fee_expense without touching held", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [transfer] = await sql<{ id: string }[]>`
      select t.id
      from public.payout_transfers t
      join public.payouts p on p.id = t.payout_id
      where p.event_id = ${event.id}::uuid
    `;
    await sql`select public.record_transfer_fee(${transfer.id}::uuid)`;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [recon] = await sql<{ mismatch: boolean }[]>`
      select mismatch from private.reconcile_event_money(${event.id}::uuid)
    `;
    expect({ fee: await feeDebit(event.id), held: held.held, mismatch: recon.mismatch }).toEqual({
      fee: 100,
      held: 0,
      mismatch: false,
    });
  });

  it("posts the GH¢8 bank transfer fee from the booking fee, not the ticket price", async () => {
    const event = await readyEvent({ face: 100_001, tickets: 1, qr: 1, kind: "bank" });
    await releaseEvent(event.id);
    const [transfer] = await sql<{ id: string }[]>`
      select t.id
      from public.payout_transfers t
      join public.payouts p on p.id = t.payout_id
      where p.event_id = ${event.id}::uuid
    `;
    await sql`select public.record_transfer_fee(${transfer.id}::uuid)`;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    expect({ fee: await feeDebit(event.id), held: held.held }).toEqual({ fee: 800, held: 0 });
  });

  it("returns a failed transfer to held, retries once with a new reference, then owner review", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`
      update public.payout_transfers set status = 'sent' where reference = ${first.reference}
    `;
    const [failed] = await sql<{ result: { retry?: boolean; reference?: string; review?: boolean } }[]>`
      select public.apply_transfer_result(${first.reference}, 'failed') as result
    `;
    const [heldOnce] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    expect(failed.result.retry).toBe(true);
    const retryRef = failed.result.reference ?? "";
    expect(retryRef).not.toBe(first.reference);
    expect(retryRef.length).toBeGreaterThan(8);
    expect(heldOnce.held).toBe(40_000);
    await sql`select public.mark_transfer_sent(${retryRef})`;
    const [again] = await sql<{ result: { retry?: boolean; review?: boolean } }[]>`
      select public.apply_transfer_result(${retryRef}, 'failed') as result
    `;
    const [heldTwice] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [rows] = await sql<{ n: number }[]>`
      select count(*)::int as n
      from public.payout_transfers
      where payout_id = (
        select payout_id from public.payout_transfers where reference = ${first.reference}
      )
    `;
    expect(again.result).toMatchObject({ retry: false, review: true });
    expect(heldTwice.held).toBe(40_000);
    expect(rows.n).toBe(2);
  });

  it("does not retry a transfer that is still pending", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const before = await transferCount();
    const [first] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sending' where reference = ${first.reference}`;
    const [pending] = await sql<{ result: { retry?: boolean } }[]>`
      select public.apply_transfer_result(${first.reference}, 'pending') as result
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    expect(pending.result.retry).toBe(false);
    expect(held.held).toBe(0);
    expect(await transferCount()).toBe(before);
  });

  it("keeps a sending transfer in the stuck review when Paystack reports pending", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`
      update public.payout_transfers
      set status = 'sending',
          sending_since = now() - interval '20 minutes',
          created_at = now() - interval '20 minutes'
      where reference = ${first.reference}
    `;
    const before = await transferCount();
    const [pending] = await sql<{ result: { retry?: boolean } }[]>`
      select public.apply_transfer_result(${first.reference}, 'pending') as result
    `;
    const [row] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${first.reference}
    `;
    const listed = await sql<{ reference: string }[]>`
      select reference from public.list_stuck_transfers()
    `;
    const [noted] = await sql<{ result: { attempts?: number; escalated?: boolean } }[]>`
      select public.note_stuck_verify_failure(${first.reference}) as result
    `;
    const [heldAfter] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    expect({
      retry: pending.result.retry,
      status: row.status,
      listed: listed.some((item) => item.reference === first.reference),
      attempts: noted.result.attempts ?? null,
      escalated: noted.result.escalated,
      held: heldAfter.held,
      transfers: await transferCount(),
    }).toEqual({
      retry: false,
      status: "sending",
      listed: true,
      attempts: 1,
      escalated: false,
      held: 0,
      transfers: before,
    });
  });

  it("gives a scheduled transfer to one sender only", async () => {
    const reference = `po-claim-${crypto.randomUUID()}`;
    await scheduleTransfer(reference, 40_000, "RCP_test_momo");
    const first = await sql<{ reference: string }[]>`
      select reference from public.claim_scheduled_transfers()
    `;
    const second = await sql<{ reference: string }[]>`
      select reference from public.claim_scheduled_transfers()
    `;
    expect(first.map((row) => row.reference)).toContain(reference);
    expect(second.map((row) => row.reference)).not.toContain(reference);
  });

  it("blocks a new event, a payout-account change, and a limit raise while debt is open", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    const slug = `debt-${crypto.randomUUID()}`;
    let eventError = "";
    let accountError = "";
    let limitError = "";
    try {
      try {
        await sql`
          insert into public.events (organizer_id, title, slug)
          values (${ORG}::uuid, 'Blocked', ${slug})
        `;
      } catch (error) {
        eventError = pgError(error);
      }
      try {
        await sql`
          update public.payout_accounts
          set account_number = '0244000201'
          where organizer_id = ${ORG}::uuid
        `;
      } catch (error) {
        accountError = pgError(error);
      }
      try {
        await sql`
          insert into public.limit_requests (organizer_id, event_id, asked_pesewas)
          values (${ORG}::uuid, ${event.id}::uuid, 5000000)
        `;
      } catch (error) {
        limitError = pgError(error);
      }
    } finally {
      await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;
      await sql`delete from public.events where slug = ${slug}`;
    }
    expect(eventError).toContain("organizer_debt");
    expect(accountError).toContain("organizer_debt");
    expect(limitError).toContain("organizer_debt");
  });

  it("does not recover an open debt from a future event's held money", async () => {
    const future = await readyEvent({ face: 20_000, tickets: 1, qr: 1, endsHoursAgo: -48, startsHoursAgo: -24 });
    const past = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const [receivable] = await sql<{ id: string }[]>`
      select private.ensure_ledger_account('organizer_debt_receivable') as id
    `;
    const [clearing] = await sql<{ id: string }[]>`
      select private.ensure_ledger_account('refunds_payable') as id
    `;
    await sql`
      select private.post_ledger_journal(
        ${`future-debt-${past.id}`},
        'organizer_debt_opened',
        ${ORG}::uuid,
        null,
        null,
        null,
        ${sql.json([
          { account_id: receivable.id, debit_pesewas: 10_000, credit_pesewas: 0 },
          { account_id: clearing.id, debit_pesewas: 0, credit_pesewas: 10_000 },
        ])}
      )
    `;
    await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    await releaseEvent(past.id);
    const [futureHeld] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${future.id}::uuid) as held
    `;
    const [pastHeld] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${past.id}::uuid) as held
    `;
    expect({ futureHeld: futureHeld.held, pastHeld: pastHeld.held }).toEqual({
      futureHeld: 20_000,
      pastHeld: 0,
    });
  });

  it("queues an owner alert when a transfer approval does not match", async () => {
    const before = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where channel = 'email' and template_id = 'transfer_approval_rejected'
    `;
    await sql`
      select public.decide_transfer_approval(
        'po-forged-alert', 40_000, 'RCP_test_momo', ${ORG}::uuid
      )
    `;
    const after = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where channel = 'email' and template_id = 'transfer_approval_rejected'
    `;
    expect(after[0].n - before[0].n).toBe(1);
  });

  it("returns money when a pending transfer is verified failed, and retries once", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'pending' where reference = ${first.reference}`;
    const [result] = await sql<{ result: { retry?: boolean } }[]>`
      select public.apply_transfer_result(${first.reference}, 'failed') as result
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    expect(result.result.retry).toBe(true);
    expect(held.held).toBe(40_000);
  });

  it("keeps one retry when failed and reversed both arrive for the same payout", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ reference: string; payout_id: string }[]>`
      select reference, payout_id from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sent' where reference = ${first.reference}`;
    await sql`select public.apply_transfer_result(${first.reference}, 'failed')`;
    await sql`select public.apply_transfer_result(${first.reference}, 'reversed')`;
    const [rows] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.payout_transfers
      where payout_id = ${first.payout_id}::uuid and attempt_no >= 2
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [released] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_released'
    `;
    const [returned] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    expect({ retries: rows.n, held: held.held, released: released.n, returned: returned.n }).toEqual({
      retries: 1,
      held: 40_000,
      released: 1,
      returned: 1,
    });
  });

  it("leaves a timed-out transfer sending so a verified failure can return the money", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ id: string; reference: string }[]>`
      select id, reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sending' where id = ${first.id}::uuid`;
    await sql`select public.block_transfer(${first.id}::uuid)`;
    const [status] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where id = ${first.id}::uuid
    `;
    const [result] = await sql<{ result: { retry?: boolean } }[]>`
      select public.apply_transfer_result(${first.reference}, 'failed') as result
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    expect(status.status).toBe("sending");
    expect(result.result.retry).toBe(true);
    expect(held.held).toBe(40_000);
  });

  it("approves a claimed sending transfer from reference, amount, and recipient", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sending' where reference = ${first.reference}`;
    const [result] = await sql<{ result: { status?: number } }[]>`
      select public.decide_transfer_approval(${first.reference}, 40000, 'RCP_test_momo', null) as result
    `;
    expect(result.result.status).toBe(200);
  });

  it("charges the fee for the recipient kind on the transfer, not a later account", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, kind: "momo" });
    await releaseEvent(event.id);
    await sql`
      update public.payout_accounts set kind = 'bank'
      where organizer_id = ${ORG}::uuid
    `;
    const [transfer] = await sql<{ id: string }[]>`
      select t.id from public.payout_transfers t
      join public.payouts p on p.id = t.payout_id
      where p.event_id = ${event.id}::uuid
    `;
    await sql`select public.record_transfer_fee(${transfer.id}::uuid)`;
    expect(await feeDebit(event.id)).toBe(100);
  });

  it("nets paid out after a return and does not double count", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sent' where reference = ${first.reference}`;
    await sql`select public.apply_transfer_result(${first.reference}, 'failed')`;
    const [summary] = await sql<{ summary: { paid_out_pesewas: number } }[]>`
      select public.organizer_money_summary(${ORG}::uuid) as summary
    `;
    const [net] = await sql<{ n: number }[]>`
      select coalesce(sum(e.credit_pesewas - e.debit_pesewas), 0)::int as n
      from public.ledger_entries e
      join public.ledger_journals j on j.id = e.journal_id
      join public.ledger_accounts a on a.id = e.account_id
      where j.organizer_id = ${ORG}::uuid and a.kind = 'payouts_paid'
    `;
    const [eventMoney] = await sql<{ row: { paid_out_pesewas: number } }[]>`
      select public.organizer_event_money(${event.id}::uuid) as row
    `;
    expect(summary.summary.paid_out_pesewas).toBe(net.n);
    expect(eventMoney.row.paid_out_pesewas).toBe(0);
  });

  it("caps a post-release refund at the ticket price and records the covered and waiting parts", async () => {
    const released = await readyEvent({ face: 250_000, tickets: 1, qr: 1 });
    await sql`
      insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
      values (${`cap-ticket:${released.id}`}, 'payout_released', ${ORG}::uuid, ${released.id}::uuid)
    `;
    const [result] = await sql<{ result: { debt_pesewas?: number; refunded_pesewas?: number; waiting_pesewas?: number } }[]>`
      select public.record_post_release_refund(${released.orderId}::uuid, 400000, 10000000) as result
    `;
    const [rows] = await sql<{ recorded: number; waiting: number }[]>`
      select
        count(*) filter (where status = 'recorded')::int as recorded,
        count(*) filter (where status = 'needs_attention')::int as waiting
      from public.refunds
      where order_id = ${released.orderId}::uuid and reason = 'post_release'
    `;
    expect(result.result).toMatchObject({
      debt_pesewas: 250_000,
      refunded_pesewas: 200_000,
      waiting_pesewas: 50_000,
    });
    expect(rows).toEqual({ recorded: 1, waiting: 1 });
  });

  it("releases when the checker recorded a name match even if the account name differs", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, accountName: "Someone Else" });
    expect(await releaseEvent(event.id)).toMatchObject({ ok: true, decision: "release", reason: "ok" });
  });

  it("blocks a free claim while debt is open", async () => {
    const eventId = crypto.randomUUID();
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, ends_at, starts_at)
      values (
        ${eventId}::uuid, ${ORG}::uuid, 'free night', ${eventId}, 'published', 'public',
        now() + interval '7 days', now() + interval '6 days'
      )
    `;
    const tier = crypto.randomUUID();
    await sql`
      insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
      values (${tier}::uuid, ${eventId}::uuid, 'Free', 0, 20)
    `;
    await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    let error = "";
    try {
      const [row] = await sql<{ result: { error?: string } }[]>`
        select public.free_claim(
          ${eventId}::uuid, ${tier}::uuid, 1, 'Ama Mensah', '+233241234567', 'free-claim-debt-key1'
        ) as result
      `;
      error = row.result.error ?? "";
    } catch (caught) {
      error = pgError(caught);
    } finally {
      await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;
    }
    expect(error).toBe("organizer_debt");
  });

  it("blocks approving a pending limit request while debt is open", async () => {
    const eventId = crypto.randomUUID();
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, ends_at)
      values (
        ${eventId}::uuid, ${ORG}::uuid, 'limit night', ${eventId}, 'published', 'public', now() + interval '7 days'
      )
    `;
    const requestId = crypto.randomUUID();
    await sql`
      insert into public.limit_requests (id, organizer_id, event_id, asked_pesewas, status)
      values (${requestId}::uuid, ${ORG}::uuid, ${eventId}::uuid, 500000, 'pending')
    `;
    await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    let error = "";
    try {
      await sql`update public.limit_requests set status = 'approved' where id = ${requestId}::uuid`;
    } catch (caught) {
      error = pgError(caught);
    } finally {
      await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;
      await sql`delete from public.limit_requests where id = ${requestId}::uuid`;
    }
    expect(error).toContain("organizer_debt");
  });

  it("keeps a later chunk scheduled when a payout is split", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ id: string; reference: string }[]>`
      select id, reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`
      select public.prepare_transfer_chunks(
        ${first.id}::uuid,
        ${sql.json([
          { reference: first.reference, amount: 10_000 },
          { reference: `${first.reference}-2`, amount: 30_000 },
        ])}
      )
    `;
    const rows = await sql<{ reference: string; status: string }[]>`
      select reference, status from public.payout_transfers
      where payout_id = (select payout_id from public.payout_transfers where id = ${first.id}::uuid)
      order by created_at
    `;
    expect(rows).toEqual([
      { reference: first.reference, status: "sending" },
      { reference: `${first.reference}-2`, status: "scheduled" },
    ]);
  });

  it("queues the daily transfer email on the Accra day, not the session day", async () => {
    await sql`set timezone to 'America/New_York'`;
    try {
      await sql`delete from public.outbox_messages where template_id = 'daily_transfer_list'`;
      await sql`
        insert into public.outbox_messages (channel, template_id, payload, created_at)
        values (
          'email', 'daily_transfer_list', '{"text":"yesterday"}'::jsonb,
          timestamptz '2026-12-03 23:00:00+00'
        )
      `;
      const [result] = await sql<{ result: { already?: boolean } }[]>`
        select public.queue_daily_transfer_email(timestamptz '2026-12-04 02:00:00+00') as result
      `;
      expect(result.result.already).toBe(false);
    } finally {
      await sql`set timezone to 'UTC'`;
    }
  });

  it("returns a claimed transfer to scheduled when the cap has no room", async () => {
    const reference = `po-noroom-${crypto.randomUUID()}`;
    await scheduleTransfer(reference, 40_000, "RCP_test_momo");
    await sql`select reference from public.claim_scheduled_transfers()`;
    const [row] = await sql<{ id: string; status: string }[]>`
      select id, status from public.payout_transfers where reference = ${reference}
    `;
    expect(row.status).toBe("sending");
    await sql`select public.prepare_transfer_chunks(${row.id}::uuid, '[]'::jsonb)`;
    const [after] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where id = ${row.id}::uuid
    `;
    expect(after.status).toBe("scheduled");
  });

  it("lets only one sender claim a later chunk", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [first] = await sql<{ id: string; reference: string }[]>`
      select id, reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    const second = `${first.reference}-2`;
    await sql`
      select public.prepare_transfer_chunks(
        ${first.id}::uuid,
        ${sql.json([
          { reference: first.reference, amount: 10_000 },
          { reference: second, amount: 30_000 },
        ])}
      )
    `;
    const [won] = await sql<{ won: boolean }[]>`
      select public.claim_transfer_chunk(${second}) as won
    `;
    const [lost] = await sql<{ won: boolean }[]>`
      select public.claim_transfer_chunk(${second}) as won
    `;
    expect(won.won).toBe(true);
    expect(lost.won).toBe(false);
    const [status] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${second}
    `;
    expect(status.status).toBe("sending");
  });

  it("records a post-release refund on the payment so the worker can send the covered part", async () => {
    const released = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await sql`
      insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
      values (${`stop:${released.id}`}, 'payout_released', ${ORG}::uuid, ${released.id}::uuid)
    `;
    await sql`select public.record_post_release_refund(${released.orderId}::uuid, 40000, 10000000)`;
    const [payment] = await sql<{ id: string; reference: string }[]>`
      select id, reference from public.payments where order_id = ${released.orderId}::uuid
    `;
    const [covered] = await sql<{ payment_id: string | null; amount_pesewas: number }[]>`
      select payment_id, amount_pesewas from public.refunds
      where order_id = ${released.orderId}::uuid and reason = 'post_release' and status = 'recorded'
    `;
    expect(covered.payment_id).toBe(payment.id);
    expect(covered.amount_pesewas).toBe(40_000);
    await sql`
      update public.refunds
      set created_at = now() - interval '3 minutes'
      where order_id = ${released.orderId}::uuid and reason = 'post_release' and status = 'recorded'
    `;
    const due = await sql<{ reference: string; amount_pesewas: number }[]>`
      select reference, amount_pesewas from public.list_due_refunds()
    `;
    expect(due).toContainEqual({ reference: payment.reference, amount_pesewas: 40_000 });
  });

  it("lists a transfer that has been sending past the safe age and not one just claimed", async () => {
    const stuck = `po-stuck-${crypto.randomUUID()}`;
    const fresh = `po-fresh-${crypto.randomUUID()}`;
    await scheduleTransfer(stuck, 40_000, "RCP_test_momo");
    await scheduleTransfer(fresh, 20_000, "RCP_test_momo");
    await sql`
      update public.payout_transfers
      set status = 'sending', created_at = now() - interval '20 minutes'
      where reference = ${stuck}
    `;
    await sql`
      update public.payout_transfers
      set status = 'sending'
      where reference = ${fresh}
    `;
    const rows = await sql<{ reference: string }[]>`
      select reference from public.list_stuck_transfers()
    `;
    const references = rows.map((row) => row.reference);
    expect(references).toContain(stuck);
    expect(references).not.toContain(fresh);
  });

  it("queues the payout sent email once when success arrives twice", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sending' where reference = ${row.reference}`;
    const count = async () => {
      const [mails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'payout_sent' and payload->>'reference' = ${row.reference}
      `;
      return mails.n;
    };
    await sql`select public.apply_transfer_result(${row.reference}, 'success')`;
    await sql`select public.apply_transfer_result(${row.reference}, 'success')`;
    expect(await count()).toBe(1);
  });

  it("keeps an in-review amount out of held", async () => {
    const [before] = await sql<{ summary: { held_pesewas: number; in_review_pesewas: number } }[]>`
      select public.organizer_money_summary(${ORG}::uuid) as summary
    `;
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 2 });
    expect(await releaseEvent(event.id)).toMatchObject({ decision: "review", reason: "qr_share" });
    const [stored] = await sql<{ amount_pesewas: number }[]>`
      select amount_pesewas from public.payouts where event_id = ${event.id}::uuid and status = 'in_review'
    `;
    const [after] = await sql<{ summary: { held_pesewas: number; in_review_pesewas: number } }[]>`
      select public.organizer_money_summary(${ORG}::uuid) as summary
    `;
    expect(after.summary.held_pesewas).toBe(before.summary.held_pesewas);
    expect(after.summary.in_review_pesewas - before.summary.in_review_pesewas).toBe(stored.amount_pesewas);
  });

  it("reports the paid amount the history row shows", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [money] = await sql<{ money: { paid_out_pesewas?: number; held_pesewas?: number } }[]>`
      select public.organizer_event_money(${event.id}::uuid) as money
    `;
    expect(money.money.held_pesewas).toBe(0);
    expect(money.money.paid_out_pesewas).toBeGreaterThan(0);
  });

  it("claims a bank transfer with its real account kind", async () => {
    const event = await readyEvent({ face: 150_000, tickets: 1, qr: 1, kind: "bank" });
    expect(await releaseEvent(event.id)).toMatchObject({ decision: "release", reason: "ok" });
    const rows = await sql<{ reference: string; recipient_kind: string }[]>`
      select reference, recipient_kind from public.claim_scheduled_transfers()
    `;
    const [ours] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    expect(rows).toContainEqual({ reference: ours.reference, recipient_kind: "bank" });
  });

  it("holds a transfer for the owner when the paid amount does not match, and emails once", async () => {
    const reference = `po-mismatch-${crypto.randomUUID()}`;
    await scheduleTransfer(reference, 40_000, "RCP_test_momo");
    await sql`update public.payout_transfers set status = 'sending' where reference = ${reference}`;
    await sql`select public.hold_transfer_mismatch(${reference})`;
    await sql`select public.hold_transfer_mismatch(${reference})`;
    const [row] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${reference}
    `;
    const [payout] = await sql<{ status: string }[]>`
      select p.status from public.payouts p
      join public.payout_transfers t on t.payout_id = p.id
      where t.reference = ${reference}
    `;
    const [mails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where dedupe_key = ${`transfer-mismatch:${reference}`}
    `;
    expect(row.status).toBe("needs_attention");
    expect(row.status).not.toBe("sent");
    expect(payout.status).toBe("in_review");
    expect(mails.n).toBe(1);
  });

  it("moves a transfer Paystack cannot verify to owner review without returning the money or sending another", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string; payout_id: string }[]>`
      select reference, payout_id from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sending' where reference = ${row.reference}`;
    const transfersBefore = await transferCount();
    for (let attempt = 0; attempt < 29; attempt += 1) {
      await sql`select public.note_stuck_verify_failure(${row.reference})`;
    }
    const [still] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${row.reference}
    `;
    expect(still.status).toBe("sending");
    await sql`select public.note_stuck_verify_failure(${row.reference})`;
    await sql`select public.note_stuck_verify_failure(${row.reference})`;
    const [after] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${row.reference}
    `;
    const [payout] = await sql<{ status: string }[]>`
      select status from public.payouts where id = ${row.payout_id}::uuid
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [returned] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    const [mails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where dedupe_key = ${`transfer-unverified:${row.reference}`}
    `;
    expect(after.status).toBe("needs_attention");
    expect(payout.status).toBe("in_review");
    expect(held.held).toBe(0);
    expect(returned.n).toBe(0);
    expect(await transferCount()).toBe(transfersBefore);
    expect(mails.n).toBe(1);
    await sql`select public.apply_transfer_result(${row.reference}, 'success')`;
    const [sent] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${row.reference}
    `;
    expect(sent.status).toBe("sent");
    expect(await feeDebit(event.id)).toBe(100);
    const [heldAfter] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    expect(heldAfter.held).toBe(0);
  });

  it("counts thirty pending verifies and moves the transfer to review without returning the money", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sending' where reference = ${row.reference}`;
    const transfersBefore = await transferCount();
    const previous = process.env.PAYOUT_RELEASE_ENABLED;
    process.env.PAYOUT_RELEASE_ENABLED = "true";
    let applied = false;
    let sent = false;
    try {
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await settleStuckTransfers({
          list: async () => [{ reference: row.reference, amountPesewas: 40_000 }],
          verify: async () => ({ ok: true as const, status: "pending", reference: row.reference }),
          noteFailure: async (reference) => {
            await sql`select public.note_stuck_verify_failure(${reference})`;
          },
          apply: async () => {
            applied = true;
          },
          send: async () => {
            sent = true;
          },
        });
      }
    } finally {
      if (previous === undefined) delete process.env.PAYOUT_RELEASE_ENABLED;
      else process.env.PAYOUT_RELEASE_ENABLED = previous;
    }
    const [after] = await sql<{ status: string; verify_failures: number }[]>`
      select status, verify_failures from public.payout_transfers where reference = ${row.reference}
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [returned] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    expect(after.verify_failures).toBe(30);
    expect(after.status).toBe("needs_attention");
    expect(applied).toBe(false);
    expect(sent).toBe(false);
    expect(held.held).toBe(0);
    expect(returned.n).toBe(0);
    expect(await transferCount()).toBe(transfersBefore);
  });

  it("counts one pending verify after 24 hours and moves the transfer to review without another transfer", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`
      update public.payout_transfers
      set status = 'sending', sending_since = now() - interval '25 hours'
      where reference = ${row.reference}
    `;
    const transfersBefore = await transferCount();
    const previous = process.env.PAYOUT_RELEASE_ENABLED;
    process.env.PAYOUT_RELEASE_ENABLED = "true";
    let applied = false;
    let sent = false;
    try {
      await settleStuckTransfers({
        list: async () => [{ reference: row.reference, amountPesewas: 40_000 }],
        verify: async () => ({ ok: true as const, status: "pending", reference: row.reference }),
        noteFailure: async (reference) => {
          await sql`select public.note_stuck_verify_failure(${reference})`;
        },
        apply: async () => {
          applied = true;
        },
        send: async () => {
          sent = true;
        },
      });
    } finally {
      if (previous === undefined) delete process.env.PAYOUT_RELEASE_ENABLED;
      else process.env.PAYOUT_RELEASE_ENABLED = previous;
    }
    const [after] = await sql<{ status: string; verify_failures: number }[]>`
      select status, verify_failures from public.payout_transfers where reference = ${row.reference}
    `;
    const [returned] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    expect(after.verify_failures).toBe(1);
    expect(after.status).toBe("needs_attention");
    expect(applied).toBe(false);
    expect(sent).toBe(false);
    expect(returned.n).toBe(0);
    expect(await transferCount()).toBe(transfersBefore);
  });

  async function escalateSending(reference: string) {
    await sql`
      update public.payout_transfers
      set status = 'sending', sending_since = now() - interval '25 hours'
      where reference = ${reference}
    `;
    await sql`select public.note_stuck_verify_failure(${reference})`;
  }

  it("returns held money once when a reviewed transfer fails, and a reversal does not return it again", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string; payout_id: string; attempt_no: number }[]>`
      select reference, payout_id, attempt_no from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    expect(row.attempt_no).toBe(1);
    await escalateSending(row.reference);
    const [reviewed] = await sql<{ status: string; payout_status: string }[]>`
      select t.status, p.status as payout_status
      from public.payout_transfers t
      join public.payouts p on p.id = t.payout_id
      where t.reference = ${row.reference}
    `;
    expect(reviewed).toEqual({ status: "needs_attention", payout_status: "in_review" });
    const [failed] = await sql<{ result: { retry?: boolean; reference?: string } }[]>`
      select public.apply_transfer_result(${row.reference}, 'failed') as result
    `;
    const retryRef = failed.result.reference ?? "";
    const [attempt2] = await sql<{ attempt_no: number; status: string }[]>`
      select attempt_no, status from public.payout_transfers where reference = ${retryRef}
    `;
    const [heldOnce] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [returnedOnce] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    expect(failed.result.retry).toBe(true);
    expect(retryRef).not.toBe(row.reference);
    expect(attempt2).toEqual({ attempt_no: 2, status: "scheduled" });
    expect(heldOnce.held).toBe(40_000);
    expect(returnedOnce.n).toBe(1);

    const [reversed] = await sql<{ result: { retry?: boolean } }[]>`
      select public.apply_transfer_result(${row.reference}, 'reversed') as result
    `;
    const [heldTwice] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [returnedTwice] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    const [retries] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.payout_transfers
      where payout_id = ${row.payout_id}::uuid and attempt_no >= 2
    `;
    expect(reversed.result.retry).toBe(false);
    expect(heldTwice.held).toBe(40_000);
    expect(returnedTwice.n).toBe(1);
    expect(retries.n).toBe(1);
  });

  it("returns held money once when a reviewed second attempt fails, and a reversal adds no retry", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string; payout_id: string }[]>`
      select reference, payout_id from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`
      update public.payout_transfers
      set attempt_no = 2
      where reference = ${row.reference}
    `;
    await escalateSending(row.reference);
    const before = await transferCount();
    const [failed] = await sql<{ result: { retry?: boolean; review?: boolean } }[]>`
      select public.apply_transfer_result(${row.reference}, 'failed') as result
    `;
    const [heldOnce] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [payout] = await sql<{ status: string }[]>`
      select status from public.payouts where id = ${row.payout_id}::uuid
    `;
    expect(failed.result).toMatchObject({ retry: false, review: true });
    expect(heldOnce.held).toBe(40_000);
    expect(payout.status).toBe("in_review");
    expect(await transferCount()).toBe(before);

    await sql`select public.apply_transfer_result(${row.reference}, 'reversed')`;
    const [heldTwice] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [returned] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    expect(heldTwice.held).toBe(40_000);
    expect(returned.n).toBe(1);
    expect(await transferCount()).toBe(before);
  });

  it("leaves the payout in review when success arrives after the transfer needed attention", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string; payout_id: string }[]>`
      select reference, payout_id from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await escalateSending(row.reference);
    const before = await transferCount();
    await sql`select public.apply_transfer_result(${row.reference}, 'success')`;
    const [transfer] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${row.reference}
    `;
    const [payout] = await sql<{ status: string }[]>`
      select status from public.payouts where id = ${row.payout_id}::uuid
    `;
    const [held] = await sql<{ held: number }[]>`
      select private.event_held_balance_pesewas(${event.id}::uuid) as held
    `;
    const [returned] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.ledger_journals
      where event_id = ${event.id}::uuid and kind = 'payout_returned'
    `;
    expect(transfer.status).toBe("sent");
    expect(payout.status).toBe("in_review");
    expect(held.held).toBe(0);
    expect(returned.n).toBe(0);
    expect(await transferCount()).toBe(before);
  });

  it("counts three stop errors before review and clears them when the stop can be read", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3, refundStatus: "recorded" });
    const [payment] = await sql<{ reference: string }[]>`
      select reference from public.payments where order_id = ${event.orderId}::uuid
    `;
    const firstTwo: { ok?: boolean; attempts?: number; escalate?: boolean }[] = [];
    for (let i = 0; i < 2; i += 1) {
      const [row] = await sql<{ result: { ok?: boolean; attempts?: number; escalate?: boolean } }[]>`
        select public.note_post_release_stop_error(${payment.reference}) as result
      `;
      firstTwo.push(row.result);
    }
    expect(firstTwo[0]).toEqual({ ok: true, attempts: 1, escalate: false });
    expect(firstTwo[1]).toEqual({ ok: true, attempts: 2, escalate: false });
    const [open] = await sql<{ status: string }[]>`
      select status from public.refunds where order_id = ${event.orderId}::uuid
    `;
    const [quiet] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where template_id = 'post_release_stop_blocked'
    `;
    expect(open.status).toBe("recorded");
    expect(quiet.n).toBe(0);

    const [third] = await sql<{ result: { ok?: boolean; attempts?: number; escalate?: boolean } }[]>`
      select public.note_post_release_stop_error(${payment.reference}) as result
    `;
    const [still] = await sql<{ status: string }[]>`
      select status from public.refunds where order_id = ${event.orderId}::uuid
    `;
    expect(third.result).toEqual({ ok: true, attempts: 3, escalate: true });
    expect(still.status).toBe("recorded");

    const [recorded] = await sql<{ result: { ok?: boolean; error?: string } }[]>`
      select public.record_post_release_refund_for_payment(${payment.reference}, 100, null) as result
    `;
    const [reset] = await sql<{ n: number }[]>`
      select post_release_stop_failures as n from public.payments where reference = ${payment.reference}
    `;
    expect(recorded.result).toMatchObject({ ok: false, error: "not_released" });
    expect(reset.n).toBe(0);

    const [again] = await sql<{ result: { ok?: boolean; attempts?: number; escalate?: boolean } }[]>`
      select public.note_post_release_stop_error(${payment.reference}) as result
    `;
    expect(again.result).toEqual({ ok: true, attempts: 1, escalate: false });
  });

  it("reviews a stuck transfer once it has been sending for 24 hours", async () => {
    const reference = `po-old-${crypto.randomUUID()}`;
    await scheduleTransfer(reference, 40_000, "RCP_test_momo");
    await sql`
      update public.payout_transfers
      set status = 'sending', sending_since = now() - interval '25 hours'
      where reference = ${reference}
    `;
    await sql`select public.note_stuck_verify_failure(${reference})`;
    const [row] = await sql<{ status: string }[]>`
      select status from public.payout_transfers where reference = ${reference}
    `;
    const [mails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where dedupe_key = ${`transfer-unverified:${reference}`}
    `;
    expect(row.status).toBe("needs_attention");
    expect(mails.n).toBe(1);
  });

  it("posts the transfer fee once when success is applied and when the send is marked", async () => {
    const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    await releaseEvent(event.id);
    const [row] = await sql<{ reference: string }[]>`
      select reference from public.payout_transfers
      where organizer_id = ${ORG}::uuid
      order by created_at desc
      limit 1
    `;
    await sql`update public.payout_transfers set status = 'sending' where reference = ${row.reference}`;
    await sql`select public.apply_transfer_result(${row.reference}, 'success')`;
    expect(await feeDebit(event.id)).toBe(100);
    await sql`select public.mark_transfer_sent(${row.reference})`;
    await sql`select public.apply_transfer_result(${row.reference}, 'success')`;
    expect(await feeDebit(event.id)).toBe(100);
  });

  it("sends one owner email when the same transfer approval is rejected twice", async () => {
    const reference = `po-repeat-${crypto.randomUUID()}`;
    await sql`select public.decide_transfer_approval(${reference}, 40000, 'RCP_test_momo', ${ORG}::uuid)`;
    await sql`select public.decide_transfer_approval(${reference}, 40000, 'RCP_test_momo', ${ORG}::uuid)`;
    const [mails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where dedupe_key = ${`transfer-approval-rejected:${reference}`}
    `;
    expect(mails.n).toBe(1);
  });

  it("caps a post-release refund when the Paystack balance is unknown", async () => {
    const released = await readyEvent({ face: 250_000, tickets: 1, qr: 1 });
    await sql`
      insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
      values (${`unknown-balance:${released.id}`}, 'payout_released', ${ORG}::uuid, ${released.id}::uuid)
    `;
    const [result] = await sql<{ result: { debt_pesewas?: number; refunded_pesewas?: number; waiting_pesewas?: number } }[]>`
      select public.record_post_release_refund(${released.orderId}::uuid, 400000, null) as result
    `;
    expect(result.result).toMatchObject({
      debt_pesewas: 250_000,
      refunded_pesewas: 200_000,
      waiting_pesewas: 50_000,
    });
  });

  it("marks a post-release refund for the owner when the stop cannot be recorded", async () => {
    const released = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
    const [payment] = await sql<{ reference: string }[]>`
      select reference from public.payments where order_id = ${released.orderId}::uuid
    `;
    await sql`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      select ${released.orderId}::uuid, id, 40000, false, 'date_change', 'recorded'
      from public.payments where reference = ${payment.reference}
    `;
    await sql`select public.note_post_release_stop_blocked(${payment.reference})`;
    await sql`select public.note_post_release_stop_blocked(${payment.reference})`;
    const [refund] = await sql<{ status: string }[]>`
      select status from public.refunds
      where order_id = ${released.orderId}::uuid and reason = 'date_change'
    `;
    const [mails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where dedupe_key = ${`post-release-stop:${payment.reference}`}
    `;
    expect(refund.status).toBe("needs_attention");
    expect(mails.n).toBe(1);
  });

  describe("014b admin money tools", () => {
    const notice = "Payouts are paused - nothing on this list will be sent";
    const organiserEmail = "organiser-a@example.test";

    type MoneyCall = { ok?: boolean; error?: string; status?: number; reason?: string };

    function asCall(value: unknown): MoneyCall {
      if (typeof value === "string") {
        try {
          return JSON.parse(value) as MoneyCall;
        } catch {
          return { ok: false, error: value };
        }
      }
      if (value && typeof value === "object") return value as MoneyCall;
      return { ok: false, error: "empty" };
    }

    function freezeLetter(organiserName: string, targetName: string, reason: string): string {
      return [
        `Hi ${organiserName},`,
        "",
        `We've paused payouts for ${targetName} while we look into something.`,
        "",
        `Reason: ${reason}`,
        "",
        "Any payout that's already on its way to you will still arrive. Payouts that haven't been sent yet are on hold until this is sorted.",
        "",
        "Just reply to this email and we'll work it out with you. We'll let you know as soon as payouts are back on.",
        "",
        "The My Ticket team",
      ].join("\n");
    }

    async function tableExists(name: string): Promise<boolean> {
      const [row] = await sql<{ n: number }[]>`
        select count(*)::int as n
        from information_schema.tables
        where table_schema = 'public' and table_name = ${name}
      `;
      return row.n === 1;
    }

    async function profileId(): Promise<string> {
      const [row] = await sql<{ id: string }[]>`
        select id from public.profiles where user_id = ${USER}::uuid
      `;
      return row.id;
    }

    async function setControls(input: { releaseEnabled: boolean; paused: boolean; reason: string }): Promise<boolean> {
      if (!(await tableExists("payout_release_controls"))) return false;
      await sql`
        insert into public.payout_release_controls (id, release_enabled, paused, pause_reason)
        values (1, ${input.releaseEnabled}, ${input.paused}, ${input.paused ? input.reason : null})
        on conflict (id) do update
          set release_enabled = excluded.release_enabled,
              paused = excluded.paused,
              pause_reason = excluded.pause_reason
      `;
      return true;
    }

    async function clearControls() {
      if (await tableExists("payout_freezes")) {
        await sql`delete from public.payout_freezes where organizer_id = ${ORG}::uuid`;
      }
      if (await tableExists("payout_release_controls")) {
        await sql`
          update public.payout_release_controls
          set release_enabled = true, paused = false, pause_reason = null
          where id = 1
        `;
      }
      await sql`update public.profiles set is_platform_owner = false where user_id = ${USER}::uuid`;
    }

    async function freezeRow(input: { eventId?: string; reason: string }): Promise<boolean> {
      if (!(await tableExists("payout_freezes"))) return false;
      const actor = await profileId();
      await sql`
        insert into public.payout_freezes (organizer_id, event_id, reason, frozen_by)
        values (
          ${ORG}::uuid,
          ${input.eventId ?? null}::uuid,
          ${input.reason},
          ${actor}::uuid
        )
      `;
      return true;
    }

    async function journalsFor(eventId: string): Promise<number> {
      const [row] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.ledger_journals
        where event_id = ${eventId}::uuid and kind = 'payout_released'
      `;
      return row.n;
    }

    async function asAdmin(aal: "aal1" | "aal2", run: (tx: postgres.TransactionSql) => Promise<MoneyCall>): Promise<MoneyCall> {
      try {
        return await sql.begin(async (tx) => {
          await tx.unsafe(`select set_config('request.jwt.claim.sub', '${USER}', true)`);
          await tx.unsafe(`select set_config('request.jwt.claims', '{"aal":"${aal}","sub":"${USER}"}', true)`);
          await tx.unsafe(`set local role authenticated`);
          return run(tx);
        });
      } catch (error) {
        return { ok: false, error: pgError(error) };
      }
    }

    async function freezeMails(reason: string) {
      const [row] = await sql<{ n: number; subject: string | null; text: string | null; to: string | null }[]>`
        select count(*)::int as n,
          max(payload->>'subject') as subject,
          max(payload->>'text') as text,
          max(payload->>'to') as to
        from public.outbox_messages
        where channel = 'email'
          and template_id = 'payout_freeze'
          and payload->>'text' like ${"%" + reason + "%"}
      `;
      return row;
    }

    it("does not release a due event while the payout release switch is off", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      const stored = await setControls({ releaseEnabled: false, paused: false, reason: "switch off" });
      const before = await transferCount();
      const result = await releaseEvent(event.id);
      const [review] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.payouts
        where event_id = ${event.id}::uuid and status = 'in_review'
      `;
      expect({
        stored,
        reason: result.reason ?? null,
        transfers: (await transferCount()) - before,
        journals: await journalsFor(event.id),
        inReview: review.n,
      }).toEqual({
        stored: true,
        reason: "release_switch_off",
        transfers: 0,
        journals: 0,
        inReview: 0,
      });
    });

    it("does not release that event from the due-payout sweep while the switch is off", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      const stored = await setControls({ releaseEnabled: false, paused: false, reason: "switch off" });
      await sql`select public.release_due_payouts()`;
      expect({ stored, journals: await journalsFor(event.id) }).toEqual({ stored: true, journals: 0 });
    });

    it("does not release a due event while all payouts are paused", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      const stored = await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      const before = await transferCount();
      const result = await releaseEvent(event.id);
      expect({
        stored,
        reason: result.reason ?? null,
        transfers: (await transferCount()) - before,
        journals: await journalsFor(event.id),
      }).toEqual({ stored: true, reason: "payouts_paused", transfers: 0, journals: 0 });
    });

    it("does not claim a scheduled transfer while all payouts are paused", async () => {
      await clearControls();
      const reference = `po-014b-pause-claim-${crypto.randomUUID().slice(0, 8)}`;
      await scheduleTransfer(reference, 40_000, "RCP_test_momo");
      const stored = await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      const claimed = await sql<{ reference: string }[]>`select reference from public.claim_scheduled_transfers()`;
      const [row] = await sql<{ status: string }[]>`
        select status from public.payout_transfers where reference = ${reference}
      `;
      expect({
        stored,
        claimed: claimed.some((item) => item.reference === reference),
        status: row.status,
      }).toEqual({ stored: true, claimed: false, status: "scheduled" });
    });

    it("rejects a scheduled approval while paused and still approves one that is already sending", async () => {
      await clearControls();
      const scheduled = `po-014b-pause-sched-${crypto.randomUUID().slice(0, 8)}`;
      const sending = `po-014b-pause-send-${crypto.randomUUID().slice(0, 8)}`;
      await scheduleTransfer(scheduled, 40_000, "RCP_test_momo");
      await scheduleTransfer(sending, 40_000, "RCP_test_momo");
      await sql`update public.payout_transfers set status = 'sending' where reference = ${sending}`;
      const stored = await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      const [scheduledRow] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(${scheduled}, 40000, 'RCP_test_momo', ${ORG}::uuid) as result
      `;
      const [sendingRow] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(${sending}, 40000, 'RCP_test_momo', ${ORG}::uuid) as result
      `;
      const [alerts] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'transfer_approval_rejected'
          and dedupe_key in (${`transfer-approval-rejected:${scheduled}`}, ${`transfer-approval-rejected:${sending}`})
      `;
      const scheduledResult = asCall(scheduledRow.result);
      const sendingResult = asCall(sendingRow.result);
      expect({
        stored,
        scheduled: { ok: scheduledResult.ok === true, status: scheduledResult.status ?? 0, reason: scheduledResult.reason ?? "" },
        sending: { ok: sendingResult.ok === true, status: sendingResult.status ?? 0, reason: sendingResult.reason ?? "" },
        alerts: alerts.n,
      }).toEqual({
        stored: true,
        scheduled: { ok: false, status: 400, reason: "payouts_paused" },
        sending: { ok: true, status: 200, reason: "approved" },
        alerts: 0,
      });
    });

    it("returns held money when a sending transfer fails during a pause, and does not claim the retry", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      expect(await releaseEvent(event.id)).toMatchObject({ reason: "ok" });
      const [first] = await sql<{ reference: string; amount_pesewas: number }[]>`
        select t.reference, t.amount_pesewas
        from public.payout_transfers t
        join public.payouts p on p.id = t.payout_id
        where p.event_id = ${event.id}::uuid
      `;
      await sql`update public.payout_transfers set status = 'sending' where reference = ${first.reference}`;
      const stored = await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      await sql`select public.apply_transfer_result(${first.reference}, 'failed')`;
      const money = await eventMoney(event.id);
      const claimed = await sql<{ reference: string }[]>`select reference from public.claim_scheduled_transfers()`;
      const rows = await sql<{ reference: string; status: string; attempt_no: number }[]>`
        select t.reference, t.status, t.attempt_no
        from public.payout_transfers t
        join public.payouts p on p.id = t.payout_id
        where p.event_id = ${event.id}::uuid
        order by t.attempt_no
      `;
      const retry = rows.find((row) => row.attempt_no === 2);
      expect({
        stored,
        held: money.held_pesewas ?? 0,
        first: rows.find((row) => row.reference === first.reference)?.status ?? null,
        retry: retry?.status ?? null,
        claimedRetry: claimed.some((row) => row.reference === retry?.reference),
      }).toEqual({
        stored: true,
        held: first.amount_pesewas,
        first: "failed",
        retry: "scheduled",
        claimedRetry: false,
      });
    });

    it("still marks a transfer sent when Paystack reports success during a pause", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      const before = await transferCount();
      expect(await releaseEvent(event.id)).toMatchObject({ reason: "ok" });
      const [first] = await sql<{ reference: string }[]>`
        select t.reference
        from public.payout_transfers t
        join public.payouts p on p.id = t.payout_id
        where p.event_id = ${event.id}::uuid
      `;
      const stored = await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      await sql`select public.apply_transfer_result(${first.reference}, 'success')`;
      const [row] = await sql<{ status: string }[]>`
        select status from public.payout_transfers where reference = ${first.reference}
      `;
      const money = await eventMoney(event.id);
      expect({
        stored,
        status: row.status,
        extra: (await transferCount()) - before - 1,
        held: money.held_pesewas ?? 0,
      }).toEqual({ stored: true, status: "sent", extra: 0, held: 0 });
    });

    it("keeps the daily transfer email during a pause and says nothing on the list will be sent", async () => {
      await clearControls();
      const stored = await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      await sql`select public.queue_daily_transfer_email('2030-01-15 10:00:00+00'::timestamptz)`;
      const [mail] = await sql<{ text: string | null }[]>`
        select payload->>'text' as text
        from public.outbox_messages
        where template_id = 'daily_transfer_list' and dedupe_key = 'daily-transfer:2030-01-15'
      `;
      expect({ stored, text: mail?.text ?? null }).toEqual({
        stored: true,
        text: `${notice}\n\nDaily list of payout transfers.`,
      });
    });

    it("does not release any event of a frozen organiser", async () => {
      await clearControls();
      const first = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      const second = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      const frozen = await freezeRow({ reason: "organiser report" });
      const before = await transferCount();
      const a = await releaseEvent(first.id);
      const b = await releaseEvent(second.id);
      expect({
        frozen,
        a: a.reason ?? null,
        b: b.reason ?? null,
        transfers: (await transferCount()) - before,
      }).toEqual({ frozen: true, a: "payouts_frozen", b: "payouts_frozen", transfers: 0 });
    });

    it("freezes one event and still releases the organiser's other event", async () => {
      await clearControls();
      const held = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      const open = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      const switched = await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      const frozen = await freezeRow({ eventId: held.id, reason: "this event only" });
      const heldResult = await releaseEvent(held.id);
      const openResult = await releaseEvent(open.id);
      expect({
        switched,
        frozen,
        held: heldResult.reason ?? null,
        heldJournals: await journalsFor(held.id),
        open: openResult.reason ?? null,
        openJournals: await journalsFor(open.id),
      }).toEqual({
        switched: true,
        frozen: true,
        held: "payouts_frozen",
        heldJournals: 0,
        open: "ok",
        openJournals: 1,
      });
    });

    it("rejects a scheduled approval for a frozen event and still approves one already sending", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      const scheduled = `po-014b-frz-sched-${crypto.randomUUID().slice(0, 8)}`;
      const sending = `po-014b-frz-send-${crypto.randomUUID().slice(0, 8)}`;
      await scheduleTransfer(scheduled, 40_000, "RCP_test_momo");
      const [payout] = await sql<{ payout_id: string }[]>`
        select payout_id from public.payout_transfers where reference = ${scheduled}
      `;
      await sql`update public.payouts set event_id = ${event.id}::uuid where id = ${payout.payout_id}::uuid`;
      await sql`
        insert into public.payout_transfers (
          payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind, attempt_no
        ) values (
          ${payout.payout_id}::uuid, ${ORG}::uuid, ${sending}, 'sending', 40000, 'RCP_test_momo', 'momo', 2
        )
      `;
      const frozen = await freezeRow({ eventId: event.id, reason: "this event only" });
      const [scheduledRow] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(${scheduled}, 40000, 'RCP_test_momo', ${ORG}::uuid) as result
      `;
      const [sendingRow] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(${sending}, 40000, 'RCP_test_momo', ${ORG}::uuid) as result
      `;
      expect({
        frozen,
        scheduled: asCall(scheduledRow.result).reason ?? null,
        scheduledStatus: asCall(scheduledRow.result).status ?? 0,
        sending: asCall(sendingRow.result).reason ?? null,
        sendingStatus: asCall(sendingRow.result).status ?? 0,
      }).toEqual({
        frozen: true,
        scheduled: "payouts_frozen",
        scheduledStatus: 400,
        sending: "approved",
        sendingStatus: 200,
      });
    });

    it("keeps selling tickets while the organiser or all payouts are frozen", async () => {
      await clearControls();
      const saleUser = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa14";
      const saleOrg = "44444444-4444-4444-4444-444444444014";
      await sql`
        insert into auth.users (id, email)
        values (${saleUser}::uuid, 'organiser-014b-sale@example.test')
        on conflict (id) do nothing
      `;
      const [saleProfile] = await sql<{ id: string }[]>`
        select id from public.profiles where user_id = ${saleUser}::uuid
      `;
      await sql`
        insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas)
        values (
          ${saleOrg}::uuid, ${saleProfile.id}::uuid, 'example-014b-sale', 'Sale Room Collective', 3000000
        )
        on conflict (id) do nothing
      `;
      const eventId = crypto.randomUUID();
      const tierId = crypto.randomUUID();
      const freeTierId = crypto.randomUUID();
      await sql`
        insert into public.events (
          id, organizer_id, title, slug, status, visibility, starts_at, ends_at
        ) values (
          ${eventId}::uuid, ${saleOrg}::uuid, 'Free Money Party', ${eventId}, 'published', 'public',
          now() + interval '6 days', now() + interval '7 days'
        )
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          (${tierId}::uuid, ${eventId}::uuid, 'General', 1000, 20),
          (${freeTierId}::uuid, ${eventId}::uuid, 'Free', 0, 20)
      `;
      const actor = await profileId();
      let frozen = false;
      if (await tableExists("payout_freezes")) {
        await sql`
          insert into public.payout_freezes (organizer_id, reason, frozen_by)
          values (${saleOrg}::uuid, 'organiser report', ${actor}::uuid)
        `;
        frozen = true;
      }
      const paused = await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      const [held] = await sql<{ result: { ok?: boolean; error?: string } }[]>`
        select public.create_hold(
          ${eventId}::uuid, ${tierId}::uuid, 1, ${`014b-hold-${eventId}`}
        ) as result
      `;
      const [free] = await sql<{ result: { ok?: boolean; error?: string } }[]>`
        select public.free_claim(
          ${eventId}::uuid, ${freeTierId}::uuid, 1, 'Ama Mensah', '+233241110014', ${`014b-free-${eventId}`}
        ) as result
      `;
      expect({
        frozen,
        paused,
        hold: held.result.error ?? (held.result.ok ? null : "not_ok"),
        free: free.result.error ?? (free.result.ok ? null : "not_ok"),
      }).toEqual({ frozen: true, paused: true, hold: null, free: null });
    });

    it("queues one organiser email in the approved words when a freeze is applied", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      await sql`update public.events set title = 'Free Money Party' where id = ${event.id}::uuid`;
      const reason = "a phone number in the poster";
      await sql`update public.profiles set is_platform_owner = true where user_id = ${USER}::uuid`;
      const first = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${event.id}::uuid, ${reason}::text) as result
        `;
        return asCall(row?.result);
      });
      const second = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${event.id}::uuid, ${reason}::text) as result
        `;
        return asCall(row?.result);
      });
      const mail = await freezeMails(reason);
      const [audit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log
        where action = 'payout.freeze' and actor_type = 'user' and metadata->>'reason' = ${reason}
      `;
      expect({
        first,
        second,
        copies: mail.n,
        subject: mail.subject,
        text: mail.text,
        to: mail.to,
        audit: audit.n,
      }).toEqual({
        first: { ok: true },
        second: { ok: false, error: "already_frozen" },
        copies: 1,
        subject: "Payouts paused on your My Ticket account",
        text: freezeLetter(NAME, "Free Money Party", reason),
        to: organiserEmail,
        audit: 1,
      });
    });

    it("does not freeze or email when the reason is blank, the second step is missing, or the caller is not the owner", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      await sql`
        insert into public.admin_allowlist (profile_id)
        select id from public.profiles where user_id = ${USER}::uuid
        on conflict (profile_id) do nothing
      `;
      await sql`update public.profiles set is_platform_owner = false where user_id = ${USER}::uuid`;
      const [beforeMails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'payout_freeze'
      `;
      const notOwner = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${event.id}::uuid, 'not the owner'::text) as result
        `;
        return asCall(row?.result);
      });
      await sql`update public.profiles set is_platform_owner = true where user_id = ${USER}::uuid`;
      const noStep = await asAdmin("aal1", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${event.id}::uuid, 'password only'::text) as result
        `;
        return asCall(row?.result);
      });
      const blank = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${event.id}::uuid, '   '::text) as result
        `;
        return asCall(row?.result);
      });
      const [mails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'payout_freeze'
      `;
      expect({ notOwner, noStep, blank, mails: mails.n - beforeMails.n }).toEqual({
        notOwner: { ok: false, error: "forbidden" },
        noStep: { ok: false, error: "mfa_required" },
        blank: { ok: false, error: "reason_required" },
        mails: 0,
      });
    });

    it("releases again after the owner unfreezes, and unfreeze does not send the freeze email", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      await sql`update public.events set title = 'Free Money Party' where id = ${event.id}::uuid`;
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      await sql`update public.profiles set is_platform_owner = true where user_id = ${USER}::uuid`;
      const reason = "sorted with the organiser";
      const frozen = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${event.id}::uuid, 'event report'::text) as result
        `;
        return asCall(row?.result);
      });
      const blocked = await releaseEvent(event.id);
      const lifted = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.unfreeze_payouts(${ORG}::uuid, ${event.id}::uuid, ${reason}::text) as result
        `;
        return asCall(row?.result);
      });
      const released = await releaseEvent(event.id);
      const mail = await freezeMails(reason);
      const frozenMail = await freezeMails("event report");
      expect({
        frozen,
        blocked: blocked.reason ?? null,
        lifted,
        released: released.reason ?? null,
        journals: await journalsFor(event.id),
        unfreezeMails: mail.n,
        freezeMails: frozenMail.n,
      }).toEqual({
        frozen: { ok: true },
        blocked: "payouts_frozen",
        lifted: { ok: true },
        released: "ok",
        journals: 1,
        unfreezeMails: 0,
        freezeMails: 1,
      });
    });

    it("does not email the organiser when payouts are paused for everyone", async () => {
      await clearControls();
      const stored = await setControls({ releaseEnabled: true, paused: true, reason: "global pause reason" });
      const [mails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'payout_freeze' and payload->>'text' like ${"%global pause reason%"}
      `;
      expect({ stored, mails: mails.n }).toEqual({ stored: true, mails: 0 });
    });

    it("does not add a transfer or take held money back when a freeze lands after release", async () => {
      await clearControls();
      const event = await readyEvent({ face: 40_000, tickets: 10, qr: 3 });
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      expect(await releaseEvent(event.id)).toMatchObject({ reason: "ok", transfers: 1 });
      const before = await transferCount();
      const frozen = await freezeRow({ eventId: event.id, reason: "after the transfer was scheduled" });
      const money = await eventMoney(event.id);
      expect({
        frozen,
        journals: await journalsFor(event.id),
        extra: (await transferCount()) - before,
        held: money.held_pesewas ?? 0,
      }).toEqual({ frozen: true, journals: 1, extra: 0, held: 0 });
    });

    it("pauses and flips the release switch only for the owner after the second step, with a written reason", async () => {
      await clearControls();
      await sql`
        insert into public.admin_allowlist (profile_id)
        select id from public.profiles where user_id = ${USER}::uuid
        on conflict (profile_id) do nothing
      `;
      await sql`update public.profiles set is_platform_owner = false where user_id = ${USER}::uuid`;
      const [beforeMails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'payout_freeze'
      `;
      const notOwner = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.set_global_payout_pause(true, 'not the owner'::text) as result
        `;
        return asCall(row?.result);
      });
      await sql`update public.profiles set is_platform_owner = true where user_id = ${USER}::uuid`;
      const noStep = await asAdmin("aal1", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.set_global_payout_pause(true, 'password only'::text) as result
        `;
        return asCall(row?.result);
      });
      const blank = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.set_global_payout_pause(true, '   '::text) as result
        `;
        return asCall(row?.result);
      });
      const pauseReason = "looking into a report";
      const paused = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.set_global_payout_pause(true, ${pauseReason}::text) as result
        `;
        return asCall(row?.result);
      });
      const lifted = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.set_global_payout_pause(false, 'sorted'::text) as result
        `;
        return asCall(row?.result);
      });
      const switchReason = "owner turned release on";
      const switched = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.set_payout_release_enabled(true, ${switchReason}::text) as result
        `;
        return asCall(row?.result);
      });
      const blankSwitch = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.set_payout_release_enabled(false, '   '::text) as result
        `;
        return asCall(row?.result);
      });
      const controls = await tableExists("payout_release_controls")
        ? await sql<{ paused: boolean; release_enabled: boolean }[]>`
            select paused, release_enabled from public.payout_release_controls where id = 1
          `
        : [];
      const [pauseAudit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log
        where action = 'payout.pause' and actor_type = 'user' and metadata->>'reason' = ${pauseReason}
      `;
      const [unpauseAudit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log
        where action = 'payout.unpause' and actor_type = 'user' and metadata->>'reason' = 'sorted'
      `;
      const [switchAudit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log
        where action = 'payout.release_switch' and actor_type = 'user' and metadata->>'reason' = ${switchReason}
      `;
      const [mails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'payout_freeze'
      `;
      expect({
        notOwner,
        noStep,
        blank,
        paused,
        lifted,
        switched,
        blankSwitch,
        pausedFlag: controls[0]?.paused ?? false,
        releaseEnabled: controls[0]?.release_enabled ?? false,
        pauseAudit: pauseAudit.n,
        unpauseAudit: unpauseAudit.n,
        switchAudit: switchAudit.n,
        mails: mails.n - beforeMails.n,
      }).toEqual({
        notOwner: { ok: false, error: "forbidden" },
        noStep: { ok: false, error: "mfa_required" },
        blank: { ok: false, error: "reason_required" },
        paused: { ok: true },
        lifted: { ok: true },
        switched: { ok: true },
        blankSwitch: { ok: false, error: "reason_required" },
        pausedFlag: false,
        releaseEnabled: true,
        pauseAudit: 1,
        unpauseAudit: 1,
        switchAudit: 1,
        mails: 0,
      });
    });

    it("does not claim a scheduled transfer or its attempt-2 row while the organiser is frozen", async () => {
      await clearControls();
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      const event = await readyEvent({ face: 10_000, tickets: 1, qr: 1 });
      const first = `po-014b-org-frz-${crypto.randomUUID().slice(0, 8)}`;
      const retry = `${first}-2`;
      const [payout] = await sql<{ id: string }[]>`
        insert into public.payouts (organizer_id, event_id)
        values (${ORG}::uuid, ${event.id}::uuid)
        returning id
      `;
      await sql`
        insert into public.payout_transfers (
          payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind, attempt_no
        ) values
          (${payout.id}::uuid, ${ORG}::uuid, ${first}, 'scheduled', 10000, 'RCP_test_momo', 'momo', 1),
          (${payout.id}::uuid, ${ORG}::uuid, ${retry}, 'scheduled', 10000, 'RCP_test_momo', 'momo', 2)
      `;
      await freezeRow({ reason: "looking into this organiser" });
      const claimed = await sql<{ reference: string }[]>`select reference from public.claim_scheduled_transfers()`;
      const rows = await sql<{ reference: string; status: string }[]>`
        select reference, status from public.payout_transfers
        where reference in (${first}, ${retry})
        order by attempt_no
      `;
      expect({
        first: rows.find((row) => row.reference === first)?.status ?? null,
        retry: rows.find((row) => row.reference === retry)?.status ?? null,
        claimedFirst: claimed.some((row) => row.reference === first),
        claimedRetry: claimed.some((row) => row.reference === retry),
      }).toEqual({
        first: "scheduled",
        retry: "scheduled",
        claimedFirst: false,
        claimedRetry: false,
      });
    });

    it("leaves a frozen event scheduled and still claims the organiser's other event", async () => {
      await clearControls();
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      const frozen = await readyEvent({ face: 10_000, tickets: 1, qr: 1 });
      const open = await readyEvent({ face: 10_000, tickets: 1, qr: 1 });
      const held = `po-014b-evt-frz-${crypto.randomUUID().slice(0, 8)}`;
      const heldRetry = `${held}-2`;
      const openRef = `po-014b-evt-open-${crypto.randomUUID().slice(0, 8)}`;
      const [heldPayout] = await sql<{ id: string }[]>`
        insert into public.payouts (organizer_id, event_id)
        values (${ORG}::uuid, ${frozen.id}::uuid)
        returning id
      `;
      const [openPayout] = await sql<{ id: string }[]>`
        insert into public.payouts (organizer_id, event_id)
        values (${ORG}::uuid, ${open.id}::uuid)
        returning id
      `;
      await sql`
        insert into public.payout_transfers (
          payout_id, organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind, attempt_no
        ) values
          (${heldPayout.id}::uuid, ${ORG}::uuid, ${held}, 'scheduled', 10000, 'RCP_test_momo', 'momo', 1),
          (${heldPayout.id}::uuid, ${ORG}::uuid, ${heldRetry}, 'scheduled', 10000, 'RCP_test_momo', 'momo', 2),
          (${openPayout.id}::uuid, ${ORG}::uuid, ${openRef}, 'scheduled', 10000, 'RCP_test_momo', 'momo', 1)
      `;
      await freezeRow({ eventId: frozen.id, reason: "this event only" });
      const claimed = await sql<{ reference: string }[]>`select reference from public.claim_scheduled_transfers()`;
      const rows = await sql<{ reference: string; status: string }[]>`
        select reference, status from public.payout_transfers
        where reference in (${held}, ${heldRetry}, ${openRef})
      `;
      const status = (reference: string) => rows.find((row) => row.reference === reference)?.status ?? null;
      expect({
        held: status(held),
        heldRetry: status(heldRetry),
        open: status(openRef),
        claimedOpen: claimed.some((row) => row.reference === openRef),
        claimedHeld: claimed.some((row) => row.reference === held || row.reference === heldRetry),
      }).toEqual({
        held: "scheduled",
        heldRetry: "scheduled",
        open: "sending",
        claimedOpen: true,
        claimedHeld: false,
      });
    });

    it("does not claim a transfer chunk while paused or while the release switch is off", async () => {
      await clearControls();
      const pausedRef = `po-014b-chunk-pause-${crypto.randomUUID().slice(0, 8)}`;
      const offRef = `po-014b-chunk-off-${crypto.randomUUID().slice(0, 8)}`;
      await scheduleTransfer(pausedRef, 10_000, "RCP_test_momo");
      await scheduleTransfer(offRef, 10_000, "RCP_test_momo");
      await setControls({ releaseEnabled: true, paused: true, reason: "looking into a report" });
      const [pausedWon] = await sql<{ won: boolean }[]>`
        select public.claim_transfer_chunk(${pausedRef}) as won
      `;
      await setControls({ releaseEnabled: false, paused: false, reason: "switch off" });
      const [offWon] = await sql<{ won: boolean }[]>`
        select public.claim_transfer_chunk(${offRef}) as won
      `;
      const rows = await sql<{ reference: string; status: string }[]>`
        select reference, status from public.payout_transfers
        where reference in (${pausedRef}, ${offRef})
      `;
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      const status = (reference: string) => rows.find((row) => row.reference === reference)?.status ?? null;
      expect({
        pausedWon: pausedWon.won,
        offWon: offWon.won,
        paused: status(pausedRef),
        off: status(offRef),
      }).toEqual({
        pausedWon: false,
        offWon: false,
        paused: "scheduled",
        off: "scheduled",
      });
    });

    it("does not claim when the payout controls row is missing", async () => {
      const reference = `po-014b-missing-${crypto.randomUUID().slice(0, 8)}`;
      await scheduleTransfer(reference, 10_000, "RCP_test_momo");
      await sql`delete from public.payout_release_controls where id = 1`;
      const claimed = await sql<{ reference: string }[]>`select reference from public.claim_scheduled_transfers()`;
      const [chunk] = await sql<{ won: boolean }[]>`
        select public.claim_transfer_chunk(${reference}) as won
      `;
      const [row] = await sql<{ status: string }[]>`
        select status from public.payout_transfers where reference = ${reference}
      `;
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      expect({
        claimed: claimed.some((item) => item.reference === reference),
        chunk: chunk.won,
        status: row.status,
      }).toEqual({ claimed: false, chunk: false, status: "scheduled" });
    });

    it("rejects a scheduled approval while the release switch is off and still approves one already sending", async () => {
      await clearControls();
      const scheduled = `po-014b-switch-sched-${crypto.randomUUID().slice(0, 8)}`;
      const sending = `po-014b-switch-send-${crypto.randomUUID().slice(0, 8)}`;
      await scheduleTransfer(scheduled, 40_000, "RCP_test_momo");
      await scheduleTransfer(sending, 40_000, "RCP_test_momo");
      await sql`update public.payout_transfers set status = 'sending' where reference = ${sending}`;
      await setControls({ releaseEnabled: false, paused: false, reason: "switch off" });
      const [scheduledRow] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(${scheduled}, 40000, 'RCP_test_momo', ${ORG}::uuid) as result
      `;
      const [sendingRow] = await sql<{ result: ApprovalResult }[]>`
        select public.decide_transfer_approval(${sending}, 40000, 'RCP_test_momo', ${ORG}::uuid) as result
      `;
      const [alerts] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'transfer_approval_rejected'
          and dedupe_key in (${`transfer-approval-rejected:${scheduled}`}, ${`transfer-approval-rejected:${sending}`})
      `;
      await setControls({ releaseEnabled: true, paused: false, reason: "on" });
      const scheduledResult = asCall(scheduledRow.result);
      const sendingResult = asCall(sendingRow.result);
      expect({
        scheduled: { ok: scheduledResult.ok === true, status: scheduledResult.status ?? 0, reason: scheduledResult.reason ?? "" },
        sending: { ok: sendingResult.ok === true, status: sendingResult.status ?? 0, reason: sendingResult.reason ?? "" },
        alerts: alerts.n,
      }).toEqual({
        scheduled: { ok: false, status: 400, reason: "release_switch_off" },
        sending: { ok: true, status: 200, reason: "approved" },
        alerts: 0,
      });
    });

    it("records a release-hold reason for the owner and refuses anyone else", async () => {
      await clearControls();
      const reason = "owner asked to release the hold";
      const notOwner = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.note_manual_payout_release(${reason}::text) as result
        `;
        return asCall(row?.result);
      });
      await sql`update public.profiles set is_platform_owner = true where user_id = ${USER}::uuid`;
      const owner = await asAdmin("aal2", async (tx) => {
        const [row] = await tx<{ result: unknown }[]>`
          select public.note_manual_payout_release(${reason}::text) as result
        `;
        return asCall(row?.result);
      });
      const [audit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log
        where action = 'payout.release_hold' and actor_type = 'user' and metadata->>'reason' = ${reason}
      `;
      expect({
        notOwner,
        owner,
        audit: audit.n,
      }).toEqual({
        notOwner: { ok: false, error: "forbidden" },
        owner: { ok: true },
        audit: 1,
      });
    });
  });
});
