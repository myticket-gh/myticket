import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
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

describe.skipIf(!ready)("money ledger", () => {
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
      expect(paid.mark_order_paid.result).toBe("issued");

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
});