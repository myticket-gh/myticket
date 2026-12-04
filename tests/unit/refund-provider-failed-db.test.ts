import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/myticket_slice1";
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

async function seedPaid(sql: postgres.Sql, holdKey: string, payKey: string) {
  await sql`
    insert into auth.users (id, email) values (${USER}::uuid, 'organiser-a@example.test')
  `;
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
  const [held] = await sql<{ create_hold: { ok?: boolean; order_id?: string; error?: string } }[]>`
    select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, ${holdKey}) as create_hold
  `;
  if (!held.create_hold.order_id) throw new Error(JSON.stringify(held.create_hold));
  const [attempt] = await sql<{ create_payment_attempt: { reference?: string; amount_pesewas?: number; error?: string } }[]>`
    select public.create_payment_attempt(
      ${held.create_hold.order_id}::uuid, ${payKey}, 'card', null,
      'Ama Mensah', '+233241234567', 'ama@example.test'
    ) as create_payment_attempt
  `;
  if (!attempt.create_payment_attempt.reference || !attempt.create_payment_attempt.amount_pesewas) {
    throw new Error(JSON.stringify(attempt.create_payment_attempt));
  }
  await sql`
    select public.mark_order_paid(
      ${attempt.create_payment_attempt.reference},
      ${attempt.create_payment_attempt.amount_pesewas},
      'GHS'
    )
  `;
  const [paid] = await sql<{
    order_id: string;
    payment_id: string;
    ticket_pesewas: number;
    booking_fee_pesewas: number;
    payment_fee_pesewas: number;
    reference: string;
  }[]>`
    select o.id as order_id, p.id as payment_id, o.ticket_pesewas, o.booking_fee_pesewas,
           o.payment_fee_pesewas, p.reference
    from public.orders o
    join public.payments p on p.order_id = o.id
    where p.reference = ${attempt.create_payment_attempt.reference}
  `;
  return paid;
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("provider-failed refund", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("provider-failed refund", fn);
}

suite(() => {
  it("keeps a Paystack-failed refund terminal, owed, and alerts the organiser once", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0001", "provfail-pay-key-00001");
      expect(paid.ticket_pesewas).toBe(1000);
      const [refund] = await sql<{ id: string; refund_reference: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'event_cancelled', 'recorded')
        returning id, refund_reference
      `;
      await sql`
        update public.refunds
        set status = 'sent', tries = 1, next_try_at = null
        where id = ${refund.id}::uuid
      `;
      const [before] = await sql<{ kinds: string }[]>`
        select coalesce(string_agg(kind || ':' || n::text, ',' order by kind), '') as kinds
        from (select kind, count(*)::int as n from public.ledger_journals group by kind) journals
      `;
      const [applied] = await sql<{ apply_refund_event: { status?: string } }[]>`
        select public.apply_refund_event(${refund.refund_reference}, '19463414', 'failed', 1000) as apply_refund_event
      `;
      expect(applied.apply_refund_event.status).toBe("needs_attention");

      const [row] = await sql<{
        status: string;
        provider_status: string | null;
        last_error: string | null;
        next_try_at: Date | null;
        amount_pesewas: number;
      }[]>`
        select status, provider_status, last_error, next_try_at, amount_pesewas
        from public.refunds where id = ${refund.id}::uuid
      `;
      expect(row.status).toBe("needs_attention");
      expect(row.provider_status).toBe("failed");
      expect(row.last_error).toBe("provider_refund_failed");
      expect(row.next_try_at).toBeNull();
      expect(row.amount_pesewas).toBe(1000);

      const due = await sql<{ reference: string }[]>`
        select reference from public.list_due_refunds() where reference = ${paid.reference}
      `;
      expect(due).toEqual([]);

      const [noted] = await sql<{ note_refund_result: { status?: string } }[]>`
        select public.note_refund_result(${refund.refund_reference}, 1000, true) as note_refund_result
      `;
      expect(noted.note_refund_result.status).not.toBe("sent");
      const [afterNote] = await sql<{ status: string }[]>`
        select status from public.refunds where id = ${refund.id}::uuid
      `;
      expect(afterNote.status).toBe("needs_attention");

      const [fees] = await sql<{ booking_fee_pesewas: number; payment_fee_pesewas: number }[]>`
        select booking_fee_pesewas, payment_fee_pesewas from public.orders where id = ${paid.order_id}::uuid
      `;
      expect(fees.booking_fee_pesewas).toBe(paid.booking_fee_pesewas);
      expect(fees.payment_fee_pesewas).toBe(paid.payment_fee_pesewas);

      const [journals] = await sql<{ kinds: string }[]>`
        select coalesce(string_agg(kind || ':' || n::text, ',' order by kind), '') as kinds
        from (select kind, count(*)::int as n from public.ledger_journals group by kind) journals
      `;
      expect(journals.kinds).toBe(before.kinds);
      expect(journals.kinds).not.toContain("refund_failed");
      const [balanced] = await sql<{ ok: boolean }[]>`
        select coalesce(sum(debit_pesewas), 0) = coalesce(sum(credit_pesewas), 0) as ok
        from public.ledger_entries
      `;
      expect(balanced.ok).toBe(true);
      const [recon] = await sql<{ mismatch: boolean }[]>`
        select mismatch from private.reconcile_event_money(${EVENT}::uuid)
      `;
      expect(recon.mismatch).toBe(false);

      const [alerts] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'refund_failed_organiser'
      `;
      expect(alerts.n).toBe(1);
      const [payload] = await sql<{ payload: { refund_id?: string; to?: string } }[]>`
        select payload from public.outbox_messages where template_id = 'refund_failed_organiser'
      `;
      expect(payload.payload.refund_id).toBe(refund.id);
      expect(JSON.stringify(payload.payload)).not.toContain("ama@example.test");
      expect(JSON.stringify(payload.payload)).not.toContain("+233241234567");
      const [audits] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action = 'refund.needs_attention'
      `;
      expect(audits.n).toBe(1);

      await sql`
        select public.apply_refund_event(${refund.refund_reference}, '19463414', 'failed', 1000)
      `;
      const [alertsAgain] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'refund_failed_organiser'
      `;
      expect(alertsAgain.n).toBe(1);
      const [journalsAgain] = await sql<{ kinds: string }[]>`
        select coalesce(string_agg(kind || ':' || n::text, ',' order by kind), '') as kinds
        from (select kind, count(*)::int as n from public.ledger_journals group by kind) journals
      `;
      expect(journalsAgain.kinds).toBe(before.kinds);

      await sql`select public.apply_refund_event(${refund.refund_reference}, '19463414', 'pending', 1000)`;
      const [still] = await sql<{ status: string }[]>`
        select status from public.refunds where id = ${refund.id}::uuid
      `;
      expect(still.status).toBe("needs_attention");
      await sql`select public.apply_refund_event(${refund.refund_reference}, '19463414', 'processed', 1000)`;
      const [paidOut] = await sql<{ status: string; amount_pesewas: number }[]>`
        select status, amount_pesewas from public.refunds where id = ${refund.id}::uuid
      `;
      expect(paidOut.status).toBe("succeeded");
      expect(paidOut.amount_pesewas).toBe(1000);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("does not write a second audit row for a second terminal Paystack status", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0009", "provfail-pay-key-00009");
      const [refund] = await sql<{ id: string; refund_reference: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'event_cancelled', 'recorded')
        returning id, refund_reference
      `;
      await sql`select public.apply_refund_event(${refund.refund_reference}, '19463414', 'failed', 1000)`;
      await sql`select public.apply_refund_event(${refund.refund_reference}, '19463414', 'needs-attention', 1000)`;
      const [audits] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action = 'refund.needs_attention'
      `;
      const [alerts] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'refund_failed_organiser'
      `;
      const [row] = await sql<{ status: string }[]>`
        select status from public.refunds where id = ${refund.id}::uuid
      `;
      expect(audits.n).toBe(1);
      expect(alerts.n).toBe(1);
      expect(row.status).toBe("needs_attention");
      await sql`select public.apply_refund_event(${refund.refund_reference}, '19463414', 'processed', 1000)`;
      const [paidOut] = await sql<{ status: string }[]>`
        select status from public.refunds where id = ${refund.id}::uuid
      `;
      expect(paidOut.status).toBe("succeeded");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("still retries our own failed POST when Paystack has not failed the refund", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0002", "provfail-pay-key-00002");
      await sql`
        insert into public.refunds (
          order_id, payment_id, amount_pesewas, includes_fees, reason, status, tries, next_try_at
        ) values (
          ${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'event_cancelled',
          'failed', 1, now() - interval '1 minute'
        )
      `;
      const due = await sql<{ reference: string }[]>`
        select reference from public.list_due_refunds() where reference = ${paid.reference}
      `;
      expect(due.map((row) => row.reference)).toContain(paid.reference);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  async function insertRefund(
    sql: postgres.Sql,
    paid: { order_id: string; payment_id: string },
    amount: number,
    status: string,
    providerStatus: string | null,
  ) {
    const [row] = await sql<{ id: string }[]>`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${amount}, false, 'date_change', 'recorded')
      returning id
    `;
    await sql`
      update public.refunds
      set status = ${status}, provider_status = ${providerStatus}
      where id = ${row.id}::uuid
    `;
    return row.id;
  }

  it("lets a provider-failed refund be reissued and still blocks an over-refund", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0003", "provfail-pay-key-00003");
      await insertRefund(sql, paid, 1000, "needs_attention", "failed");
      await sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'manual_reissue', 'recorded')
      `;
      const [count] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
      expect(count.n).toBe(2);
      await expect(sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'buyer_request', 'recorded')
      `).rejects.toThrow(/refund cap exceeded/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("lets a needs-attention provider status be reissued", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0008", "provfail-pay-key-00008");
      await insertRefund(sql, paid, 1000, "needs_attention", "needs-attention");
      await sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'manual_reissue', 'recorded')
      `;
      const [count] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
      expect(count.n).toBe(2);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("still blocks a second refund when the first send has not been rejected by Paystack", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0004", "provfail-pay-key-00004");
      await insertRefund(sql, paid, 1000, "failed", null);
      await expect(sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'manual_reissue', 'recorded')
      `).rejects.toThrow(/refund cap exceeded/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("still ignores a cancelled refund when checking the ticket-price cap", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0005", "provfail-pay-key-00005");
      await insertRefund(sql, paid, 1000, "cancelled", null);
      await sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'manual_reissue', 'recorded')
      `;
      const [count] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
      expect(count.n).toBe(2);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("still blocks an over-refund and a needs_attention row Paystack has not failed", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const partial = await seedPaid(sql, "provfail-hold-key-0006", "provfail-pay-key-00006");
      await insertRefund(sql, partial, 600, "recorded", null);
      await expect(sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${partial.order_id}::uuid, ${partial.payment_id}::uuid, 500, false, 'manual_reissue', 'recorded')
      `).rejects.toThrow(/refund cap exceeded/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("still counts needs_attention when Paystack has not reported a failure", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const paid = await seedPaid(sql, "provfail-hold-key-0007", "provfail-pay-key-00007");
      await insertRefund(sql, paid, 1000, "needs_attention", null);
      await expect(sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.order_id}::uuid, ${paid.payment_id}::uuid, 1000, false, 'manual_reissue', 'recorded')
      `).rejects.toThrow(/refund cap exceeded/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);
});
