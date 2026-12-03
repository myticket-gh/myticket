import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/myticket_slice1";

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
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of files) {
    const source = preprocess(name, readFileSync(path.join(dir, name), "utf8"));
    await sql.unsafe(source);
  }
}

async function seedOrganiser(sql: postgres.Sql) {
  await sql`
    insert into auth.users (id, email)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'::uuid, 'organiser-a@example.test')
    on conflict (id) do nothing
  `;
  const [row] = await sql<{ profile_id: string }[]>`
    select id as profile_id from public.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'::uuid
  `;
  const orgId = "44444444-4444-4444-4444-444444444444";
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas)
    values (${orgId}, ${row.profile_id}, 'example-a', 'Example Collective A', 3000000)
    on conflict (id) do nothing
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    values (${orgId}, ${row.profile_id}, 'owner')
    on conflict do nothing
  `;
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const ledgerDbRequired = process.env.CI === "true";

function moneyLedgerSuite(fn: () => void) {
  if (ledgerDbRequired && !ready) {
    describe("money ledger", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("money ledger", fn);
}

moneyLedgerSuite(() => {
  it("balances paid orders and flags reconciliation", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-ledger', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'ledger-hold-key-00000001'
        ) as create_hold
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string; amount_pesewas: number } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'ledger-pay-key-00001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      const [paid] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS') as mark_order_paid
      `;
      expect(paid.mark_order_paid.result).toBe("paid");

      const [heldBalance] = await sql<{ held_pesewas: number }[]>`
        select private.event_held_balance_pesewas('66666666-6666-6666-6666-666666666666'::uuid) as held_pesewas
      `;
      expect(heldBalance.held_pesewas).toBe(10000);

      const [balanceOk] = await sql<{ ok: boolean }[]>`
        select coalesce(sum(debit_pesewas), 0) = coalesce(sum(credit_pesewas), 0) as ok
        from public.ledger_entries
      `;
      expect(balanceOk.ok).toBe(true);

      const [recon] = await sql<{ mismatch: boolean; expected_held_pesewas: number }[]>`
        select mismatch, expected_held_pesewas
        from private.reconcile_event_money('66666666-6666-6666-6666-666666666666'::uuid)
      `;
      expect(recon.mismatch).toBe(false);
      expect(recon.expected_held_pesewas).toBe(10000);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("books duplicate charges to refunds payable with fees included", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-dup', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'dup-hold-key-000000001'
        ) as create_hold
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'dup-pay-key-0000001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      await sql`select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS')`;
      await sql`
        insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
        values (${held.create_hold.order_id}, '44444444-4444-4444-4444-444444444444', 'mt_dup_second', 'pending', 10964, 'GHS')
      `;
      await sql`select public.mark_order_paid('mt_dup_second', 10964, 'GHS')`;

      const [heldBalance] = await sql<{ held_pesewas: number }[]>`
        select private.event_held_balance_pesewas('66666666-6666-6666-6666-666666666666'::uuid) as held_pesewas
      `;
      expect(heldBalance.held_pesewas).toBe(10000);

      const [refundsPayable] = await sql<{ balance: number }[]>`
        select private.ledger_system_balance_pesewas('refunds_payable'::public.ledger_account_kind) as balance
      `;
      expect(refundsPayable.balance).toBe(10964);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("does not double-post duplicate charge webhooks", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-replay', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'replay-hold-key-0000001'
        ) as create_hold
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'replay-pay-key-00001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      await sql`select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS')`;
      await sql`
        insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
        values (${held.create_hold.order_id}, '44444444-4444-4444-4444-444444444444', 'mt_replay_dup', 'pending', 10964, 'GHS')
      `;
      const [first] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid('mt_replay_dup', 10964, 'GHS') as mark_order_paid
      `;
      expect(first.mark_order_paid.result).toBe("duplicate_refund");
      const [second] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid('mt_replay_dup', 10964, 'GHS') as mark_order_paid
      `;
      expect(second.mark_order_paid.result).toBe("duplicate_noop");
      const [refundCount] = await sql<{ count: string }[]>`
        select count(*)::text as count from public.refunds where reason = 'duplicate'
      `;
      expect(refundCount.count).toBe("1");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("books refund reserve as ceiling of 1% of ticket face", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-reserve', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'reserve-hold-key-000001'
        ) as create_hold
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'reserve-pay-key-0001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      await sql`select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS')`;
      const [reserveCredit] = await sql<{ credit: number }[]>`
        select coalesce(sum(e.credit_pesewas), 0)::int as credit
        from public.ledger_entries e
        join public.ledger_accounts a on a.id = e.account_id
        where a.kind = 'refund_reserve'
      `;
      expect(reserveCredit.credit).toBe(100);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("posts a journal for paystack_refund orphan rows", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-orphan', 'published', 'public', true, now() + interval '7 days')
      `;
      const [payment] = await sql<{ id: string }[]>`
        insert into public.payments (organizer_id, reference, status, amount_pesewas, currency)
        values ('44444444-4444-4444-4444-444444444444', 'mt_orphan_pay', 'verified', 5000, 'GHS')
        returning id
      `;
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (payment_id, amount_pesewas, includes_fees, reason, status)
        values (${payment.id}::uuid, 5000, true, 'paystack_refund', 'sent')
        returning id
      `;
      const [journals] = await sql<{ count: string }[]>`
        select count(*)::text as count from public.ledger_journals where refund_id = ${refund.id}::uuid
      `;
      expect(journals.count).toBe("1");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("posts coupon_exhausted refunds like duplicate with fees included", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-coupon', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      await sql`
        insert into public.coupons (event_id, code, kind, percent_off, max_uses, active) values
          ('66666666-6666-6666-6666-666666666666', 'ONCE', 'percent', 0, 1, true)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'coupon-hold-key-000001'
        ) as create_hold
      `;
      const [applied] = await sql<{ apply_coupon: { ok: boolean } }[]>`
        select public.apply_coupon(${held.create_hold.order_id}::uuid, 'ONCE') as apply_coupon
      `;
      expect(applied.apply_coupon.ok).toBe(true);
      await sql`
        update public.coupons set max_uses = 0
        where event_id = '66666666-6666-6666-6666-666666666666' and upper(code) = 'ONCE'
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string; amount_pesewas: number } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'coupon-pay-key-00001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      const buyerTotal = attempt.create_payment_attempt.amount_pesewas;
      const [paid] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${attempt.create_payment_attempt.reference}, ${buyerTotal}, 'GHS') as mark_order_paid
      `;
      expect(paid.mark_order_paid.result).toBe("coupon_exhausted");
      const [heldBalance] = await sql<{ held_pesewas: number }[]>`
        select private.event_held_balance_pesewas('66666666-6666-6666-6666-666666666666'::uuid) as held_pesewas
      `;
      expect(heldBalance.held_pesewas).toBe(0);
      const [lines] = await sql<{ clearing_debit: number; refunds_credit: number }[]>`
        select
          coalesce(sum(e.debit_pesewas) filter (where a.kind = 'buyer_payment_clearing'), 0)::int as clearing_debit,
          coalesce(sum(e.credit_pesewas) filter (where a.kind = 'refunds_payable'), 0)::int as refunds_credit
        from public.ledger_entries e
        join public.ledger_accounts a on a.id = e.account_id
        join public.ledger_journals j on j.id = e.journal_id
        join public.refunds r on r.id = j.refund_id
        where r.reason = 'coupon_exhausted'
      `;
      expect(lines.clearing_debit).toBe(buyerTotal);
      expect(lines.refunds_credit).toBe(buyerTotal);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("rejects idempotent journal replay with different lines", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-idem', 'published', 'public', true, now() + interval '7 days')
      `;
      const clearing = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('buyer_payment_clearing'::public.ledger_account_kind) as id
      `;
      const held = await sql<{ id: string }[]>`
        select private.ensure_ledger_account(
          'organizer_held'::public.ledger_account_kind,
          '44444444-4444-4444-4444-444444444444'::uuid,
          '66666666-6666-6666-6666-666666666666'::uuid
        ) as id
      `;
      const lines = [
        { account_id: clearing[0].id, debit_pesewas: 100, credit_pesewas: 0 },
        { account_id: held[0].id, debit_pesewas: 0, credit_pesewas: 100 },
      ];
      await sql`
        select private.post_ledger_journal(
          'test-idem-key-00000001', 'test', null, null, null, null, ${sql.json(lines)}
        )
      `;
      const badLines = [
        { account_id: clearing[0].id, debit_pesewas: 200, credit_pesewas: 0 },
        { account_id: held[0].id, debit_pesewas: 0, credit_pesewas: 200 },
      ];
      await expect(
        sql`
          select private.post_ledger_journal(
            'test-idem-key-00000001', 'test', null, null, null, null, ${sql.json(badLines)}
          )
        `,
      ).rejects.toMatchObject({ code: "23505" });
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("rejects ledger entries without journal_id", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      const clearing = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('buyer_payment_clearing'::public.ledger_account_kind) as id
      `;
      await expect(
        sql`
          insert into public.ledger_entries (journal_id, account_id, debit_pesewas, credit_pesewas)
          values (null, ${clearing[0].id}::uuid, 1, 0)
        `,
      ).rejects.toThrow(/journal_id/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("refuses cross-organiser money summary", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into auth.users (id, email)
        values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2'::uuid, 'organiser-b@example.test')
        on conflict (id) do nothing
      `;
      const [profileB] = await sql<{ id: string }[]>`
        select id from public.profiles where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2'::uuid
      `;
      await sql`
        insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas)
        values ('55555555-5555-5555-5555-555555555555', ${profileB.id}, 'example-b', 'Example B', 3000000)
        on conflict (id) do nothing
      `;
      await sql`
        insert into public.organizer_members (organizer_id, profile_id, role)
        values ('55555555-5555-5555-5555-555555555555', ${profileB.id}, 'owner')
        on conflict do nothing
      `;
      await expect(
        sql.begin(async (tx) => {
          await tx`select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', true)`;
          await tx`select set_config('request.jwt.claim.role', 'authenticated', true)`;
          await tx`set local role authenticated`;
          await tx`select public.organizer_money_summary('55555555-5555-5555-5555-555555555555'::uuid)`;
        }),
      ).rejects.toMatchObject({ code: "42501" });
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("flags forced held reconciliation mismatch", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-mismatch', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'mismatch-hold-key-00001'
        ) as create_hold
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'mismatch-pay-key-0001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      await sql`select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS')`;
      const heldAcct = await sql<{ id: string }[]>`
        select private.ensure_ledger_account(
          'organizer_held'::public.ledger_account_kind,
          '44444444-4444-4444-4444-444444444444'::uuid,
          '66666666-6666-6666-6666-666666666666'::uuid
        ) as id
      `;
      const clearing = await sql<{ id: string }[]>`
        select private.ensure_ledger_account('buyer_payment_clearing'::public.ledger_account_kind) as id
      `;
      await sql`
        select private.post_ledger_journal(
          'skew-held-extra-00000001',
          'test_skew',
          '44444444-4444-4444-4444-444444444444'::uuid,
          '66666666-6666-6666-6666-666666666666'::uuid,
          null,
          null,
          ${sql.json([
            { account_id: clearing[0].id, debit_pesewas: 500, credit_pesewas: 0 },
            { account_id: heldAcct[0].id, debit_pesewas: 0, credit_pesewas: 500 },
          ])}
        )
      `;
      const [recon] = await sql<{ mismatch: boolean }[]>`
        select mismatch from private.reconcile_event_money('66666666-6666-6666-6666-666666666666'::uuid)
      `;
      expect(recon.mismatch).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  function serverWouldRefund(result: string): boolean {
    return result === "late_refund" || result === "duplicate_refund" || result === "coupon_exhausted";
  }

  it("does not book a second refund when coupon_exhausted is replayed", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-coupon-replay', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      await sql`
        insert into public.coupons (event_id, code, kind, percent_off, max_uses, active) values
          ('66666666-6666-6666-6666-666666666666', 'ONCE', 'percent', 0, 1, true)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'coupon-replay-hold-0001'
        ) as create_hold
      `;
      const [applied] = await sql<{ apply_coupon: { ok: boolean } }[]>`
        select public.apply_coupon(${held.create_hold.order_id}::uuid, 'ONCE') as apply_coupon
      `;
      expect(applied.apply_coupon.ok).toBe(true);
      await sql`
        update public.coupons set max_uses = 0
        where event_id = '66666666-6666-6666-6666-666666666666' and upper(code) = 'ONCE'
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string; amount_pesewas: number } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'coupon-replay-pay-0001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      const amount = attempt.create_payment_attempt.amount_pesewas;
      const reference = attempt.create_payment_attempt.reference;
      const [first] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${reference}, ${amount}, 'GHS') as mark_order_paid
      `;
      const [second] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${reference}, ${amount}, 'GHS') as mark_order_paid
      `;
      expect(first.mark_order_paid.result).toBe("coupon_exhausted");
      expect(second.mark_order_paid.result).toBe("duplicate_noop");
      const refundCalls = [first.mark_order_paid.result, second.mark_order_paid.result].filter(serverWouldRefund).length;
      expect(refundCalls).toBe(1);
      const [refunds] = await sql<{ count: string }[]>`
        select count(*)::text as count from public.refunds where reason = 'coupon_exhausted'
      `;
      const [journals] = await sql<{ count: string }[]>`
        select count(*)::text as count
        from public.ledger_journals j
        join public.refunds r on r.id = j.refund_id
        where r.reason = 'coupon_exhausted'
      `;
      expect(refunds.count).toBe("1");
      expect(journals.count).toBe("1");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("does not book a second refund when late_refund is replayed", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night', 'example-late-replay', 'published', 'public', true, now() + interval '7 days')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 1)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'late-replay-hold-000001'
        ) as create_hold
      `;
      expect(held.create_hold.ok).toBe(true);
      await sql`
        update public.ticket_tiers set quantity = 0
        where id = '12121212-1212-1212-1212-121212121212'
      `;
      const [attempt] = await sql<{ create_payment_attempt: { reference: string; amount_pesewas: number } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'late-replay-pay-00001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      const amount = attempt.create_payment_attempt.amount_pesewas;
      const reference = attempt.create_payment_attempt.reference;
      const [first] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${reference}, ${amount}, 'GHS') as mark_order_paid
      `;
      const [second] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${reference}, ${amount}, 'GHS') as mark_order_paid
      `;
      expect(first.mark_order_paid.result).toBe("late_refund");
      expect(second.mark_order_paid.result).toBe("duplicate_noop");
      const refundCalls = [first.mark_order_paid.result, second.mark_order_paid.result].filter(serverWouldRefund).length;
      expect(refundCalls).toBe(1);
      const [refunds] = await sql<{ count: string }[]>`
        select count(*)::text as count from public.refunds where reason = 'late'
      `;
      const [journals] = await sql<{ count: string }[]>`
        select count(*)::text as count
        from public.ledger_journals j
        join public.refunds r on r.id = j.refund_id
        where r.reason = 'late'
      `;
      const [order] = await sql<{ status: string }[]>`
        select status from public.orders where id = ${held.create_hold.order_id}::uuid
      `;
      expect(refunds.count).toBe("1");
      expect(journals.count).toBe("1");
      expect(order.status).toBe("refunded");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("lets two connections create the same system ledger account", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    const left = postgres(databaseUrl!, { max: 1 });
    const right = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await left`select 1 as warm`;
      await right`select 1 as warm`;
      await sql`delete from public.ledger_entries`;
      await sql`delete from public.ledger_journals`;
      await sql`delete from public.ledger_accounts where organizer_id is null and event_id is null`;
      await sql`
        create or replace function public.test_pause_ledger_insert()
        returns trigger language plpgsql as $fn$
        begin
          perform pg_sleep(1);
          return new;
        end;
        $fn$
      `;
      await sql`
        create trigger test_pause_ledger_insert
        before insert on public.ledger_accounts
        for each row execute function public.test_pause_ledger_insert()
      `;
      const call = (db: postgres.Sql) =>
        db`select private.ensure_ledger_account('paystack_fee_liability'::public.ledger_account_kind) as id`.then(
          (rows) => ({ status: "ok" as const, id: String(rows[0]?.id ?? "") }),
          (error: { code?: string; message?: string }) => ({
            status: "error" as const,
            code: error.code ?? "",
            message: error.message ?? "",
          }),
        );
      const [a, b] = await Promise.all([call(left), call(right)]);
      expect(a.status, JSON.stringify(a)).toBe("ok");
      expect(b.status, JSON.stringify(b)).toBe("ok");
    } finally {
      await sql.end({ timeout: 2 });
      await left.end({ timeout: 2 });
      await right.end({ timeout: 2 });
    }
  }, 120_000);

  it("rejects unbalanced ledger journals at commit", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await expect(
        sql.begin(async (tx) => {
          const [journal] = await tx<{ id: string }[]>`
            insert into public.ledger_journals (idempotency_key, kind)
            values ('unbalanced-journal-00001', 'test_bad')
            returning id
          `;
          const clearing = await tx<{ id: string }[]>`
            select private.ensure_ledger_account('buyer_payment_clearing'::public.ledger_account_kind) as id
          `;
          await tx`
            insert into public.ledger_entries (journal_id, account_id, debit_pesewas, credit_pesewas)
            values (${journal.id}::uuid, ${clearing[0].id}::uuid, 100, 0)
          `;
        }),
      ).rejects.toThrow(/does not balance/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);
});