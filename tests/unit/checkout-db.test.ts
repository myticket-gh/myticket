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
  const files = readdirSync(dir).filter((name) => name.endsWith(".sql")).sort();
  for (const name of files) {
    const source = preprocess(name, readFileSync(path.join(dir, name), "utf8"));
    await sql.unsafe(source);
  }
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;

describe.skipIf(!ready)("checkout database", () => {
  it("sells exactly 5 of the last 5 tickets to 50 buyers, then puts expired holds back", async () => {
    const sql = postgres(databaseUrl!, { max: 60, connect_timeout: 5 });
    try {
      await resetAndMigrate(sql);
      const [profile] = await sql<{ id: string }[]>`
        insert into auth.users (id, email)
        values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'example-organiser-a@example.test')
        returning id
      `;
      // The signup trigger creates the profile. Point the organiser at it.
      const [row] = await sql<{ profile_id: string }[]>`
        select id as profile_id from public.profiles where user_id = ${profile.id}
      `;
      const orgId = "44444444-4444-4444-4444-444444444444";
      const eventId = "66666666-6666-6666-6666-666666666666";
      const tierId = "12121212-1212-1212-1212-121212121212";
      await sql`
        insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas)
        values (${orgId}, ${row.profile_id}, 'example-a', 'Example Collective A', 3000000)
      `;
      await sql`
        insert into public.organizer_members (organizer_id, profile_id, role)
        values (${orgId}, ${row.profile_id}, 'owner')
      `;
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example)
        values (${eventId}, ${orgId}, 'Example Night', 'example-race', 'published', 'public', true)
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity, admits_count)
        values (${tierId}, ${eventId}, 'Last seats', 10000, 5, 1)
      `;

      const attempts = await Promise.all(
        Array.from({ length: 50 }, (_, index) =>
          sql<{ create_hold: { ok: boolean; error?: string } }[]>`
            select public.create_hold(
              ${eventId}::uuid, ${tierId}::uuid, 1, ${`race-key-${index.toString().padStart(4, "0")}-abcdefgh`}
            ) as create_hold
          `.then((result) => result[0].create_hold),
        ),
      );
      const wins = attempts.filter((item) => item.ok);
      const soldOut = attempts.filter((item) => !item.ok && item.error === "sold_out");
      expect(wins).toHaveLength(5);
      expect(soldOut).toHaveLength(45);

      await sql`update public.ticket_holds set expires_at = now() - interval '1 minute' where tier_id = ${tierId}`;
      const [expired] = await sql<{ expire_checkout_holds: number }[]>`
        select public.expire_checkout_holds() as expire_checkout_holds
      `;
      expect(expired.expire_checkout_holds).toBe(5);

      const [again] = await sql<{ create_hold: { ok: boolean } }[]>`
        select public.create_hold(
          ${eventId}::uuid, ${tierId}::uuid, 1, ${"after-expiry-key-0001abcd"}
        ) as create_hold
      `;
      expect(again.create_hold.ok).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);

  it("marks paid only from a verified amount, and hides another organiser's sales", async () => {
    const sql = postgres(databaseUrl!, { max: 4 });
    try {
      await resetAndMigrate(sql);
      await sql`
        insert into auth.users (id, email) values
          ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'example-organiser-a@example.test'),
          ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'example-organiser-b@example.test')
      `;
      const profiles = await sql<{ id: string; user_id: string }[]>`
        select id, user_id from public.profiles
      `;
      const profileA = profiles.find((row) => row.user_id === "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1")!.id;
      const profileB = profiles.find((row) => row.user_id === "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2")!.id;
      await sql`
        insert into public.organizers (id, owner_profile_id, slug, display_name) values
          ('44444444-4444-4444-4444-444444444444', ${profileA}, 'example-a', 'Example A'),
          ('55555555-5555-5555-5555-555555555555', ${profileB}, 'example-b', 'Example B')
      `;
      await sql`
        insert into public.organizer_members (organizer_id, profile_id, role) values
          ('44444444-4444-4444-4444-444444444444', ${profileA}, 'owner'),
          ('55555555-5555-5555-5555-555555555555', ${profileB}, 'owner')
      `;
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, is_example) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night A', 'example-a', 'published', true),
          ('77777777-7777-7777-7777-777777777777', '55555555-5555-5555-5555-555555555555', 'Example Night B', 'example-b', 'draft', true)
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 1)
      `;
      const [quoted] = await sql<{ buyer: number }[]>`
        select (private.quote_order_fees('[{"unit_price_pesewas":10000,"quantity":1,"admits_count":1}]'::jsonb)->>'buyer_total_pesewas')::int as buyer
      `;
      expect(quoted.buyer).toBe(10964);

      const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'pay-key-000000000001'
        ) as create_hold
      `;
      expect(held.create_hold.ok).toBe(true);
      const [attempt] = await sql<{ create_payment_attempt: { ok: boolean; reference: string; amount_pesewas: number } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id}::uuid, 'pay-once-1', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      expect(attempt.create_payment_attempt.amount_pesewas).toBe(10964);

      const [mismatch] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 1, 'GHS') as mark_order_paid
      `;
      expect(mismatch.mark_order_paid.result).toBe("amount_mismatch");

      const [paid] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS') as mark_order_paid
      `;
      expect(paid.mark_order_paid.result).toBe("issued");
      const [replay] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS') as mark_order_paid
      `;
      expect(replay.mark_order_paid.result).toBe("duplicate_noop");

      await sql`
        insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
        values (
          ${held.create_hold.order_id}, '44444444-4444-4444-4444-444444444444',
          'mt_second_charge', 'pending', 10964, 'GHS'
        )
      `;
      const [duplicate] = await sql<{ mark_order_paid: { result: string; refund_pesewas: number; includes_fees: boolean } }[]>`
        select public.mark_order_paid('mt_second_charge', 10964, 'GHS') as mark_order_paid
      `;
      expect(duplicate.mark_order_paid.result).toBe("duplicate_refund");
      expect(duplicate.mark_order_paid.refund_pesewas).toBe(10964);
      expect(duplicate.mark_order_paid.includes_fees).toBe(true);

      await sql.begin(async (tx) => {
        await tx.unsafe(`select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', true)`);
        await tx.unsafe(`set local role authenticated`);
        const [seen] = await tx<{ n: number }[]>`
          select count(*)::int as n from public.events
          where organizer_id = '55555555-5555-5555-5555-555555555555'
        `;
        expect(seen.n).toBe(0);
        const [phone] = await tx<{ ok: boolean }[]>`
          select has_column_privilege('authenticated', 'public.orders', 'buyer_phone', 'select') as ok
        `;
        expect(phone.ok).toBe(false);
      });
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);
});
