import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/postgres";
const ORG = "44444444-4444-4444-4444-444444444444";
const USER = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const EVENT = "77777777-7777-7777-7777-777777777777";
const TIER = "12121212-1212-1212-1212-121212121212";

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

type Paid = {
  order_id: string;
  payment_id: string;
  ticket_pesewas: number;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string;
};

async function seedPaid(sql: postgres.Sql, holdKey: string, payKey: string): Promise<Paid> {
  await sql`insert into auth.users (id, email) values (${USER}::uuid, 'owner@example.test')`;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas)
    select ${ORG}::uuid, id, 'example-a', 'Example Collective A', 3000000
    from public.profiles where user_id = ${USER}::uuid
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    select ${ORG}::uuid, id, 'owner' from public.profiles where user_id = ${USER}::uuid
  `;
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at)
    values (${EVENT}::uuid, ${ORG}::uuid, 'Example Night', ${holdKey}, 'published', 'public', true, now() + interval '7 days')
  `;
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values (${TIER}::uuid, ${EVENT}::uuid, 'General', 1000, 20)
  `;
  const [held] = await sql<{ create_hold: { order_id?: string } }[]>`
    select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, ${holdKey}) as create_hold
  `;
  if (!held.create_hold.order_id) throw new Error("hold failed");
  const [attempt] = await sql<{ create_payment_attempt: { reference?: string; amount_pesewas?: number } }[]>`
    select public.create_payment_attempt(
      ${held.create_hold.order_id}::uuid, ${payKey}, 'card', null,
      'Ama Mensah', '+233241234567', 'ama@example.test'
    ) as create_payment_attempt
  `;
  if (!attempt.create_payment_attempt.reference || !attempt.create_payment_attempt.amount_pesewas) {
    throw new Error("payment attempt failed");
  }
  await sql`
    select public.mark_order_paid(
      ${attempt.create_payment_attempt.reference},
      ${attempt.create_payment_attempt.amount_pesewas},
      'GHS'
    )
  `;
  const [paid] = await sql<Paid[]>`
    select o.id as order_id, p.id as payment_id, o.ticket_pesewas, o.buyer_name, o.buyer_phone, o.buyer_email
    from public.orders o
    join public.payments p on p.order_id = o.id
    where p.reference = ${attempt.create_payment_attempt.reference}
  `;
  await sql`update public.profiles set is_platform_owner = true where user_id = ${USER}::uuid`;
  await sql.unsafe(`select set_config('request.jwt.claim.sub', '${USER}', true)`);
  await sql.unsafe(`select set_config('request.jwt.claims', '{"aal":"aal2","sub":"${USER}"}', true)`);
  return paid;
}

async function jsonbCall(sql: postgres.Sql, query: string, params: unknown[] = []): Promise<Record<string, unknown>> {
  try {
    const rows = await sql.unsafe(query, params as never[]);
    const value = rows[0] ? Object.values(rows[0] as Record<string, unknown>)[0] : null;
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
    return { ok: false, error: "empty" };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "missing" };
  }
}

function tokenFrom(text: string | null | undefined): string {
  return text?.match(/refund-details\/([0-9a-f]{32})/)?.[1] ?? "";
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("015b refund details and balance", () => {
      it("requires a reachable local DATABASE_URL", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("015b refund details and balance", fn);
}

suite(() => {
  let sql: postgres.Sql;

  beforeAll(async () => {
    sql = postgres(databaseUrl!, { max: 1 });
    await resetAndMigrate(sql);
  }, 120_000);

  afterAll(async () => {
    await sql.end({ timeout: 1 }).catch(() => undefined);
  });

  it("sends one details link for a Paystack refusal, then stores and approves without paying", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "details-hold-key-0001", "details-pay-key-00001");
      expect(paid.ticket_pesewas).toBe(1000);
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, provider_status, last_error)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${paid.ticket_pesewas}, false, 'event_cancelled', 'needs_attention', null, 'missing_refund_reference')
        returning id
      `;

      const missing = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Buyer wallet was refused",
      ]);
      expect(missing).toMatchObject({ ok: false, error: "not_eligible" });

      await sql`
        update public.refunds
        set reason = 'post_release', last_error = null, provider_status = null
        where id = ${refund.id}::uuid
      `;
      const waiting = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Buyer wallet was refused",
      ]);
      expect(waiting).toMatchObject({ ok: false, error: "not_eligible" });

      await sql`
        update public.refunds
        set reason = 'event_cancelled', provider_status = 'failed', last_error = 'provider_refund_failed', amount_pesewas = ${paid.ticket_pesewas + 1}
        where id = ${refund.id}::uuid
      `;
      const over = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Buyer wallet was refused",
      ]);
      expect(over).toMatchObject({ ok: false, error: "over_cap" });

      await sql`update public.refunds set amount_pesewas = ${paid.ticket_pesewas} where id = ${refund.id}::uuid`;
      const blank = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "   ",
      ]);
      expect(blank).toMatchObject({ ok: false, error: "reason_required" });

      const queued = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Buyer wallet was refused",
      ]);
      expect(queued).toMatchObject({ ok: true, already: false });
      expect(queued).not.toHaveProperty("token");
      expect(JSON.stringify(queued)).not.toMatch(/[0-9a-f]{32}/);

      const again = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Buyer wallet was refused",
      ]);
      expect(again).toMatchObject({ ok: true, already: true });

      const [mails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'refund_details_link'
      `;
      const [mail] = await sql<{ text: string; to: string }[]>`
        select payload->>'text' as text, payload->>'to' as to
        from public.outbox_messages where template_id = 'refund_details_link'
      `;
      const [whatsapp] = await sql<{ to: string; n: number }[]>`
        select payload->>'to' as to, count(*)::int as n
        from public.outbox_messages where template_id = 'refund_details_whatsapp'
        group by payload->>'to'
      `;
      expect(mails.n).toBe(1);
      expect(mail.to).toBe(paid.buyer_email);
      expect(whatsapp.to).toBe(paid.buyer_phone);
      expect(whatsapp.n).toBe(1);
      const token = tokenFrom(mail.text);
      expect(token).toHaveLength(32);

      const [link] = await sql<{ live: number; days: boolean; leaked: boolean }[]>`
        select
          count(*) filter (where consumed_at is null and revoked_at is null)::int as live,
          bool_and(expires_at > now() + interval '6 days' and expires_at < now() + interval '8 days') as days,
          bool_or(encode(token_hash, 'hex') = ${token}) as leaked
        from public.refund_detail_links
      `;
      expect(link.live).toBe(1);
      expect(link.days).toBe(true);
      expect(link.leaked).toBe(false);

      const preview = await jsonbCall(sql, `select public.preview_refund_details($1::text) as result`, [token]);
      expect(preview).toMatchObject({ ok: true, amount_pesewas: paid.ticket_pesewas });
      const [untouched] = await sql<{ attempts: number; consumed: string | null }[]>`
        select attempts, consumed_at::text as consumed from public.refund_detail_links
      `;
      expect(untouched.attempts).toBe(0);
      expect(untouched.consumed).toBeNull();

      await sql`update public.refunds set amount_pesewas = ${paid.ticket_pesewas + 50} where id = ${refund.id}::uuid`;
      const overSubmit = await jsonbCall(
        sql,
        `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
        [token, "mtn", "0241234567", "Ama Mensah"],
      );
      expect(overSubmit).toMatchObject({ ok: false, error: "over_cap" });
      await sql`update public.refunds set amount_pesewas = ${paid.ticket_pesewas}, includes_fees = true where id = ${refund.id}::uuid`;
      const fees = await jsonbCall(
        sql,
        `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
        [token, "mtn", "0241234567", "Ama Mensah"],
      );
      expect(fees).toMatchObject({ ok: false, error: "fees_not_refunded" });
      await sql`update public.refunds set includes_fees = false where id = ${refund.id}::uuid`;
      const [stillLive] = await sql<{ attempts: number; consumed: string | null }[]>`
        select attempts, consumed_at::text as consumed from public.refund_detail_links
      `;
      expect(stillLive.attempts).toBe(0);
      expect(stillLive.consumed).toBeNull();

      const wrongNetwork = await jsonbCall(
        sql,
        `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
        [token, "visa", "0241999999", "Ama Mensah"],
      );
      expect(wrongNetwork.ok).toBe(false);
      const matched = await jsonbCall(
        sql,
        `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
        [token, "telecel", "0241234567", "  ama   mensah "],
      );
      expect(matched).toMatchObject({ ok: true, name_matches: true });
      const used = await jsonbCall(
        sql,
        `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
        [token, "mtn", "0241234567", "Ama Mensah"],
      );
      expect(used).toMatchObject({ ok: false, error: "used" });

      const [stored] = await sql<{
        network: string;
        name_matches: boolean;
        amount_pesewas: number;
        status: string;
        phone: string;
      }[]>`
        select network, name_matches, amount_pesewas, status, phone
        from public.refund_detail_submissions
      `;
      const [refundRow] = await sql<{ status: string }[]>`select status from public.refunds where id = ${refund.id}::uuid`;
      expect(stored.network).toBe("telecel");
      expect(stored.name_matches).toBe(true);
      expect(stored.amount_pesewas).toBe(paid.ticket_pesewas);
      expect(stored.status).toBe("submitted");
      expect(stored.phone).not.toBe("0241234567");
      expect(refundRow.status).toBe("needs_attention");

      const listed = await jsonbCall(sql, `select public.admin_refund_attention() as result`);
      const listedText = JSON.stringify(listed);
      expect(listed.ok).toBe(true);
      expect(listedText).toContain("4567");
      expect(listedText).not.toContain("0241234567");
      expect(listedText).not.toContain(token);
      expect(listedText).toContain("telecel");
      expect(listedText).toContain("Ama Mensah");

      const submissionId = String(
        ((listed.submissions as { submission_id?: string }[] | undefined) ?? [])[0]?.submission_id ?? "",
      );
      expect(submissionId).toMatch(/^[0-9a-f-]{36}$/);
      const [beforeTransfers] = await sql<{ n: number }[]>`select count(*)::int as n from public.payout_transfers`;
      const approved = await jsonbCall(
        sql,
        `select public.admin_decide_refund_details($1::uuid, $2::text, $3::text) as result`,
        [submissionId, "approve", "Name matches the order"],
      );
      expect(approved).toMatchObject({ ok: true, already: false });
      const approvedAgain = await jsonbCall(
        sql,
        `select public.admin_decide_refund_details($1::uuid, $2::text, $3::text) as result`,
        [submissionId, "approve", "Name matches the order"],
      );
      expect(approvedAgain).toMatchObject({ ok: true, already: true });
      const [after] = await sql<{ status: string; refund_status: string; audits: number; transfers: number }[]>`
        select s.status,
               r.status as refund_status,
               (select count(*)::int from public.audit_log where action = 'refund_details.approved') as audits,
               (select count(*)::int from public.payout_transfers) as transfers
        from public.refund_detail_submissions s
        join public.refunds r on r.id = s.refund_id
      `;
      expect(after.status).toBe("approved");
      expect(after.refund_status).toBe("needs_attention");
      expect(after.audits).toBe(1);
      expect(after.transfers).toBe(beforeTransfers.n);

      const [tables] = await sql<{ rls: boolean; policies: number }[]>`
        select c.relrowsecurity as rls,
               (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = 'refund_detail_submissions'
      `;
      expect(tables?.rls).toBe(true);
      expect(tables?.policies).toBe(0);
      let anonMessage = "";
      await sql`savepoint anon_read`;
      try {
        await sql.unsafe(`set local role anon`);
        await sql.unsafe(`select phone from public.refund_detail_submissions`);
      } catch (error) {
        anonMessage = error instanceof Error ? error.message : "";
      }
      await sql`rollback to savepoint anon_read`;
      expect(anonMessage).toMatch(/permission denied/i);

      const [grants] = await sql<{ anon_preview: boolean; auth_queue: boolean; service_queue: boolean }[]>`
        select
          has_function_privilege('anon', 'public.preview_refund_details(text)', 'EXECUTE') as anon_preview,
          has_function_privilege('authenticated', 'public.admin_queue_refund_details_link(uuid,text)', 'EXECUTE') as auth_queue,
          has_function_privilege('service_role', 'public.admin_queue_refund_details_link(uuid,text)', 'EXECUTE') as service_queue
      `;
      expect(grants.anon_preview).toBe(true);
      expect(grants.auth_queue).toBe(true);
      expect(grants.service_queue).toBe(false);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("locks a link after five bad submissions and still allows one live link only", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "details-hold-key-0002", "details-pay-key-00002");
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, provider_status, last_error)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${paid.ticket_pesewas}, false, 'event_cancelled', 'needs_attention', 'needs-attention', 'provider_refund_failed')
        returning id
      `;
      const queued = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Paystack needs a new wallet",
      ]);
      expect(queued).toMatchObject({ ok: true });
      const [mail] = await sql<{ text: string }[]>`
        select payload->>'text' as text from public.outbox_messages where template_id = 'refund_details_link'
      `;
      const token = tokenFrom(mail?.text);
      expect(token).toHaveLength(32);
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const bad = await jsonbCall(
          sql,
          `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
          [token, "visa", "0241000000", "Ama Mensah"],
        );
        expect(bad.ok, `attempt ${attempt}`).toBe(false);
        expect(bad.error).not.toBe("locked");
      }
      const locked = await jsonbCall(
        sql,
        `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
        [token, "mtn", "0241234567", "Ama Mensah"],
      );
      expect(locked).toMatchObject({ ok: false, error: "locked" });
      const [row] = await sql<{ attempts: number; consumed: string | null }[]>`
        select attempts, consumed_at::text as consumed from public.refund_detail_links
      `;
      expect(row.attempts).toBe(5);
      expect(row.consumed).toBeNull();
      const second = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Paystack needs a new wallet",
      ]);
      expect(second).toMatchObject({ ok: true, already: true });
      const [live] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.refund_detail_links where consumed_at is null and revoked_at is null
      `;
      expect(live.n).toBe(1);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("checks Paystack once a day, flags a low balance without pausing, and blocks new sends on a separate hold", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "balance-hold-key-0001", "balance-pay-key-00001");
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${paid.ticket_pesewas}, false, 'event_cancelled', 'needs_attention')
        returning id
      `;
      const accountId = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('organizer_held'::public.ledger_account_kind, ${ORG}::uuid, ${EVENT}::uuid) as id
      `;
      const [journal] = await sql<{ id: string }[]>`
        insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
        values ('015b-held', 'test_held', ${ORG}::uuid, ${EVENT}::uuid)
        returning id
      `;
      await sql`
        insert into public.ledger_entries (journal_id, account_id, debit_pesewas, credit_pesewas)
        values (${journal.id}::uuid, ${accountId[0].id}::uuid, 0, 50000)
      `;
      const [systemHeld] = await sql<{ balance: number }[]>`
        select private.ledger_system_balance_pesewas('organizer_held'::public.ledger_account_kind) as balance
      `;
      expect(systemHeld.balance).toBe(0);

      await sql`update public.payout_release_controls set release_enabled = false, paused = false where id = 1`;
      const first = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(first).toMatchObject({ ok: true, claimed: true });
      const overlap = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(overlap).toMatchObject({ claimed: false, reason: "in_flight" });

      const unknown = await jsonbCall(
        sql,
        `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text) as result`,
        [false, null, "unknown"],
      );
      expect(unknown.ok).toBe(true);
      const unknownView = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(unknownView).toMatchObject({
        ok: true,
        state: "unknown",
        hold_active: false,
        balance_pesewas: null,
      });
      expect(unknownView.low).not.toBe(true);
      const [paused] = await sql<{ paused: boolean }[]>`
        select paused from public.payout_release_controls where id = 1
      `;
      expect(paused.paused).toBe(false);

      const retry = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(retry).toMatchObject({ claimed: true });
      const low = await jsonbCall(
        sql,
        `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text) as result`,
        [true, 100, null],
      );
      expect(low).toMatchObject({ ok: true, low: true });
      const [check] = await sql<{
        balance_pesewas: number;
        held_pesewas: number;
        open_refund_pesewas: number;
        low: boolean;
        ok: boolean;
      }[]>`
        select balance_pesewas, held_pesewas, open_refund_pesewas, low, ok
        from public.paystack_balance_checks
        where ok
        order by checked_at desc
        limit 1
      `;
      expect(check.balance_pesewas).toBe(100);
      expect(check.held_pesewas).toBeGreaterThanOrEqual(50_000);
      expect(check.open_refund_pesewas).toBeGreaterThanOrEqual(paid.ticket_pesewas);
      expect(check.low).toBe(true);
      expect(check.ok).toBe(true);
      const [notices] = await sql<{ n: number; to: string }[]>`
        select count(*)::int as n, min(payload->>'to') as to
        from public.outbox_messages
        where template_id = 'paystack_balance_low'
      `;
      expect(notices.n).toBe(1);
      expect(notices.to).toBe("owner@example.test");
      const settled = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(settled).toMatchObject({ claimed: false });
      const [stillOne] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'paystack_balance_low'
      `;
      expect(stillOne.n).toBe(1);

      const lowView = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(lowView).toMatchObject({ state: "low", hold_active: true, stale: false, balance_pesewas: 100 });

      await sql`
        update public.paystack_balance_checks
        set checked_at = now() - interval '28 hours'
        where not ok
      `;
      await sql`
        update public.paystack_balance_checks
        set checked_at = now() - interval '27 hours'
        where ok
      `;
      const stale = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(stale.stale).toBe(true);
      expect(stale.state).not.toBe("ok");
      await sql`
        update public.paystack_balance_checks
        set checked_at = now() - interval '1 hour'
        where ok
      `;
      const fresh = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(fresh).toMatchObject({ stale: false, state: "low" });

      await sql`update public.payout_release_controls set release_enabled = true, paused = false where id = 1`;
      await sql`
        insert into public.payout_transfers (organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind)
        values (${ORG}::uuid, 'po-015b-balance', 'scheduled', 1000, 'RCP_test', 'momo')
      `;
      const blocked = await jsonbCall(
        sql,
        `select public.decide_transfer_approval($1::text, $2::int, $3::text, $4::uuid) as result`,
        ["po-015b-balance", 1000, "RCP_test", ORG],
      );
      expect(blocked).toMatchObject({ ok: false, reason: "balance_hold" });
      const [claimedWhileHeld] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.claim_scheduled_transfers()
      `;
      expect(claimedWhileHeld.n).toBe(0);
      const [stillScheduled] = await sql<{ status: string }[]>`
        select status from public.payout_transfers where reference = 'po-015b-balance'
      `;
      expect(stillScheduled.status).toBe("scheduled");

      const cleared = await jsonbCall(sql, `select public.admin_clear_paystack_balance_hold($1::text) as result`, [
        "Owner checked the Paystack balance",
      ]);
      expect(cleared).toMatchObject({ ok: true, already: false });
      const [controls] = await sql<{ paused: boolean; release_enabled: boolean }[]>`
        select paused, release_enabled from public.payout_release_controls where id = 1
      `;
      expect(controls.paused).toBe(false);
      expect(controls.release_enabled).toBe(true);
      const [claimedAfter] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.claim_scheduled_transfers()
      `;
      expect(claimedAfter.n).toBe(1);

      await sql`delete from public.paystack_balance_claims`;
      await sql`delete from public.paystack_balance_checks`;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const claimed = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
        expect(claimed.claimed, `cap attempt ${attempt}`).toBe(true);
        const failed = await jsonbCall(
          sql,
          `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text) as result`,
          [false, null, "unknown"],
        );
        expect(failed.ok).toBe(true);
      }
      const capped = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(capped).toMatchObject({ claimed: false, reason: "capped" });
      const [hold] = await sql<{ active: boolean }[]>`select active from public.payout_balance_holds where id = 1`;
      expect(hold.active).toBe(false);
      void refund;
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("replaces a link that locked after five bad submits and revokes the old one", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "details-hold-key-0003", "details-pay-key-00003");
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, provider_status, last_error)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${paid.ticket_pesewas}, false, 'event_cancelled', 'needs_attention', 'failed', 'provider_refund_failed')
        returning id
      `;
      const queued = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Paystack needs a new wallet",
      ]);
      expect(queued).toMatchObject({ ok: true, already: false });
      const [mail] = await sql<{ text: string }[]>`
        select payload->>'text' as text from public.outbox_messages where template_id = 'refund_details_link'
      `;
      const token = tokenFrom(mail?.text);
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const bad = await jsonbCall(
          sql,
          `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
          [token, "visa", "0241000000", "Ama Mensah"],
        );
        expect(bad.ok).toBe(false);
      }
      const attention = await jsonbCall(sql, `select public.admin_refund_attention() as result`);
      const listed = (attention.refunds as { link?: string }[] | undefined) ?? [];
      expect(listed[0]?.link).not.toBe("live");
      const second = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
        refund.id,
        "Send a replacement after the lock",
      ]);
      expect(second).toMatchObject({ ok: true, already: false });
      const [rows] = await sql<{ revoked: number; fresh: number }[]>`
        select
          count(*) filter (where revoked_at is not null)::int as revoked,
          count(*) filter (where consumed_at is null and revoked_at is null and attempts = 0)::int as fresh
        from public.refund_detail_links
      `;
      expect(rows.revoked).toBe(1);
      expect(rows.fresh).toBe(1);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("stores 0, 233, 2330 and +233 numbers as the same 233 form", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "details-hold-key-0004", "details-pay-key-00004");
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, provider_status, last_error)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${paid.ticket_pesewas}, false, 'event_cancelled', 'needs_attention', 'failed', 'provider_refund_failed')
        returning id
      `;
      const forms = ["0247654321", "233247654321", "2330247654321", "+233247654321"];
      for (const phone of forms) {
        const queued = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
          refund.id,
          "New wallet number",
        ]);
        expect(queued).toMatchObject({ ok: true, already: false });
        const [mail] = await sql<{ text: string }[]>`
          select m.payload->>'text' as text
          from public.outbox_messages m
          join public.refund_detail_links l
            on m.dedupe_key = 'refund-details-link:' || l.id::text
          where l.consumed_at is null and l.revoked_at is null
        `;
        const saved = await jsonbCall(
          sql,
          `select public.submit_refund_details($1::text, $2::text, $3::text, $4::text) as result`,
          [tokenFrom(mail?.text), "mtn", phone, "Ama Mensah"],
        );
        expect(saved, phone).toMatchObject({ ok: true });
        const [row] = await sql<{ phone: string }[]>`
          select phone from public.refund_detail_submissions order by created_at desc limit 1
        `;
        expect(row.phone, phone).toBe("233247654321");
      }
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("does not settle a finish for a mismatched attempt or one from the previous Accra day", async () => {
    await sql`begin`;
    try {
      await sql`delete from public.paystack_balance_checks`;
      await sql`delete from public.paystack_balance_claims`;
      const first = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(first.claimed).toBe(true);
      expect(first.attempt_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

      const mismatch = await jsonbCall(
        sql,
        `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text, $4::uuid) as result`,
        [true, 100, null, "00000000-0000-0000-0000-000000000000"],
      );
      expect(mismatch).toMatchObject({ ok: false, error: "attempt_mismatch" });
      const [checks] = await sql<{ n: number }[]>`select count(*)::int as n from public.paystack_balance_checks`;
      expect(checks.n).toBe(0);

      await sql`update public.paystack_balance_claims set in_flight_until = now() - interval '1 minute'`;
      const second = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(second.claimed).toBe(true);
      expect(second.attempt_id).not.toBe(first.attempt_id);
      const stale = await jsonbCall(
        sql,
        `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text, $4::uuid) as result`,
        [true, 100, null, first.attempt_id],
      );
      expect(stale).toMatchObject({ ok: false, error: "attempt_mismatch" });

      await sql`
        update public.paystack_balance_claims
        set accra_day = ((now() at time zone 'Africa/Accra')::date - 1)
      `;
      const crossed = await jsonbCall(
        sql,
        `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text, $4::uuid) as result`,
        [true, 100, null, second.attempt_id],
      );
      expect(crossed).toMatchObject({ ok: false, error: "attempt_expired" });
      const [after] = await sql<{ n: number; settled: boolean }[]>`
        select count(*)::int as n, coalesce(bool_or(settled), false) as settled from public.paystack_balance_checks
      `;
      expect(after.n).toBe(0);
      const [claim] = await sql<{ settled: boolean }[]>`select settled from public.paystack_balance_claims`;
      expect(claim.settled).toBe(false);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("spaces failed balance attempts ten minutes apart and caps the day after three", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "balance-hold-key-0002", "balance-pay-key-00002");
      await sql`delete from public.paystack_balance_checks`;
      await sql`delete from public.paystack_balance_claims`;
      const first = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(first.claimed).toBe(true);
      const failed = await jsonbCall(
        sql,
        `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text) as result`,
        [false, null, "unknown"],
      );
      expect(failed.ok).toBe(true);
      const soon = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(soon).toMatchObject({ claimed: false, reason: "waiting" });

      for (let attempt = 2; attempt <= 3; attempt += 1) {
        await sql`
          update public.paystack_balance_claims
          set next_attempt_at = now() - interval '1 minute', in_flight_until = null
        `;
        const claimed = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
        expect(claimed.claimed, `spaced ${attempt}`).toBe(true);
        const miss = await jsonbCall(
          sql,
          `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text, $4::uuid) as result`,
          [false, null, "unknown", claimed.attempt_id],
        );
        expect(miss.ok, `finish ${attempt}`).toBe(true);
      }
      const capped = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(capped).toMatchObject({ claimed: false, reason: "capped" });
      const view = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(view.state).toBe("failed");
      void paid;
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("does not block a scheduled transfer when the Paystack balance is low", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "balance-hold-key-0003", "balance-pay-key-00003");
      await sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${paid.ticket_pesewas}, false, 'event_cancelled', 'needs_attention')
      `;
      await sql`delete from public.paystack_balance_checks`;
      await sql`delete from public.paystack_balance_claims`;
      const claimed = await jsonbCall(sql, `select public.claim_daily_paystack_balance() as result`);
      expect(claimed.claimed).toBe(true);
      const low = await jsonbCall(
        sql,
        `select public.finish_daily_paystack_balance($1::boolean, $2::int, $3::text) as result`,
        [true, 100, null],
      );
      expect(low).toMatchObject({ ok: true, low: true });
      const [notices] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'paystack_balance_low'
      `;
      expect(notices.n).toBe(1);
      await sql`update public.payout_release_controls set release_enabled = true, paused = false where id = 1`;
      await sql`
        insert into public.payout_transfers (organizer_id, reference, status, amount_pesewas, recipient_code, recipient_kind)
        values (${ORG}::uuid, 'po-015b-warn-only', 'scheduled', 1000, 'RCP_test', 'momo')
      `;
      const decided = await jsonbCall(
        sql,
        `select public.decide_transfer_approval($1::text, $2::int, $3::text, $4::uuid) as result`,
        ["po-015b-warn-only", 1000, "RCP_test", ORG],
      );
      expect(decided.reason).not.toBe("balance_hold");
      expect(decided.ok).toBe(true);
      const [paused] = await sql<{ paused: boolean }[]>`
        select paused from public.payout_release_controls where id = 1
      `;
      expect(paused.paused).toBe(false);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("leaves a refund-details email pending while a normal email is leased", async () => {
    await sql`begin`;
    try {
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await sql`
        insert into public.outbox_messages (channel, template_id, payload, status, dedupe_key, created_at)
        values
          ('email', 'refund_details_link', '{"to":"buyer@example.test"}'::jsonb, 'pending', 'red-refund-details-mail', now()),
          ('email', 'ticket_issued', '{"to":"buyer@example.test"}'::jsonb, 'pending', 'red-normal-mail', now() - interval '1 minute')
      `;
      await sql`select public.claim_email_outbox(20, 'worker-015b')`;
      const rows = await sql<{ template_id: string; status: string }[]>`
        select template_id, status
        from public.outbox_messages
        where dedupe_key in ('red-refund-details-mail', 'red-normal-mail')
        order by template_id
      `;
      expect(rows).toEqual([
        { template_id: "refund_details_link", status: "pending" },
        { template_id: "ticket_issued", status: "leased" },
      ]);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("indexes refund detail submissions by refund", async () => {
    const [index] = await sql<{ n: number }[]>`
      select count(*)::int as n
      from pg_indexes
      where schemaname = 'public'
        and tablename = 'refund_detail_submissions'
        and indexdef ilike '%(refund_id)%'
    `;
    expect(index.n).toBeGreaterThan(0);
  });
});
