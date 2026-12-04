import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
    refundStatus?: string;
    dateWindow?: boolean;
    payoutMode?: string;
    debt?: boolean;
  }) {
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
    await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
    const eventId = crypto.randomUUID();
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, ends_at)
      values (
        ${eventId}::uuid, ${ORG}::uuid, 'future', ${eventId}, 'published', 'public', now() + interval '7 days'
      )
    `;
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
    ["name mismatch", { accountName: "Someone Else" }, "name_mismatch"],
    ["open debt", { debt: true }, "open_debt"],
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
});
