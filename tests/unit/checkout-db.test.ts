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
  const files = readdirSync(dir).filter((name) => name.endsWith(".sql")).sort();
  for (const name of files) {
    const source = preprocess(name, readFileSync(path.join(dir, name), "utf8"));
    await sql.unsafe(source);
  }
}

async function seedOrganiser(sql: postgres.Sql, userId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1") {
  await sql`
    insert into auth.users (id, email)
    values (${userId}::uuid, ${`${userId}@example.test`})
    on conflict (id) do nothing
  `;
  const [row] = await sql<{ profile_id: string }[]>`
    select id as profile_id from public.profiles where user_id = ${userId}::uuid
  `;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name)
    values ('44444444-4444-4444-4444-444444444444', ${row.profile_id}, 'example-a', 'Example A')
    on conflict (id) do nothing
  `;
  return row.profile_id;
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
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night A', 'example-a', 'published', 'public', true),
          ('77777777-7777-7777-7777-777777777777', '55555555-5555-5555-5555-555555555555', 'Example Night B', 'example-b', 'draft', 'public', true)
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
      const [afterMismatch] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${attempt.create_payment_attempt.reference}, 10964, 'GHS') as mark_order_paid
      `;
      expect(afterMismatch.mark_order_paid.result).toBe("duplicate_noop");
      await sql`update public.ticket_holds set status = 'expired' where order_id = ${held.create_hold.order_id}::uuid`;
      await sql`update public.orders set status = 'expired' where id = ${held.create_hold.order_id}::uuid`;

      const [heldPaid] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'pay-key-000000000002'
        ) as create_hold
      `;
      expect(heldPaid.create_hold.ok).toBe(true);
      const [paidAttempt] = await sql<{ create_payment_attempt: { ok: boolean; reference: string; amount_pesewas: number } }[]>`
        select public.create_payment_attempt(
          ${heldPaid.create_hold.order_id}::uuid, 'pay-once-2', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      const [paid] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${paidAttempt.create_payment_attempt.reference}, 10964, 'GHS') as mark_order_paid
      `;
      expect(paid.mark_order_paid.result).toBe("paid");
      const [replay] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${paidAttempt.create_payment_attempt.reference}, 10964, 'GHS') as mark_order_paid
      `;
      expect(replay.mark_order_paid.result).toBe("duplicate_noop");
      const [wrongAfterPaid] = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(${paidAttempt.create_payment_attempt.reference}, 1, 'GHS') as mark_order_paid
      `;
      expect(wrongAfterPaid.mark_order_paid.result).toBe("duplicate_noop");

      await sql`
        insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
        values (
          ${heldPaid.create_hold.order_id}, '44444444-4444-4444-4444-444444444444',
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

  it("lets exactly one of eight buyers take a one-use coupon", async () => {
    const sql = postgres(databaseUrl!, { max: 8 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night A', 'example-a', 'published', 'public', true)
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 20)
      `;
      await sql`
        insert into public.coupons (event_id, code, kind, percent_off, max_uses, active) values
          ('66666666-6666-6666-6666-666666666666', 'ONCE', 'percent', 10, 1, true)
      `;
      const holds = await Promise.all(
        Array.from({ length: 8 }, (_, index) =>
          sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
            select public.create_hold(
              '66666666-6666-6666-6666-666666666666'::uuid,
              '12121212-1212-1212-1212-121212121212'::uuid,
              1, ${`coupon-race-key-${index}-0001`}
            ) as create_hold
          `.then((rows) => rows[0].create_hold),
        ),
      );
      expect(holds.every((hold) => hold.ok)).toBe(true);
      const applied = await Promise.all(
        holds.map((hold) =>
          sql<{ apply_coupon: { ok: boolean; error?: string } }[]>`
            select public.apply_coupon(${hold.order_id}::uuid, 'ONCE') as apply_coupon
          `.then((rows) => rows[0].apply_coupon),
        ),
      );
      expect(applied.filter((item) => item.ok)).toHaveLength(1);
      expect(applied.filter((item) => !item.ok).every((item) => item.error === "used_up")).toBe(true);

      const winner = holds[applied.findIndex((item) => item.ok)];
      const [attempt] = await sql<{ create_payment_attempt: { ok: boolean; reference: string; amount_pesewas: number } }[]>`
        select public.create_payment_attempt(
          ${winner.order_id}::uuid, 'coupon-pay-00000001', 'momo', 'mtn',
          'Ama Mensah', '+233241234567', 'ama@example.test'
        ) as create_payment_attempt
      `;
      const paid = await sql<{ mark_order_paid: { result: string } }[]>`
        select public.mark_order_paid(
          ${attempt.create_payment_attempt.reference},
          ${attempt.create_payment_attempt.amount_pesewas},
          'GHS'
        ) as mark_order_paid
      `;
      expect(paid[0].mark_order_paid.result).toBe("paid");
      const [uses] = await sql<{ uses: number }[]>`select uses from public.coupons where code = 'ONCE'`;
      expect(uses.uses).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);

  it("refuses a hold and a free claim after the event has ended or been cancelled", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, ends_at, is_example) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Ended night', 'ended-night', 'published', now() - interval '1 hour', true),
          ('77777777-7777-7777-7777-777777777777', '44444444-4444-4444-4444-444444444444', 'Cancelled night', 'cancelled-night', 'cancelled', now() + interval '1 day', true)
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 10),
          ('14141414-1414-1414-1414-141414141414', '66666666-6666-6666-6666-666666666666', 'Free', 0, 10),
          ('13131313-1313-1313-1313-131313131313', '77777777-7777-7777-7777-777777777777', 'Free', 0, 10)
      `;
      const [endedHold] = await sql<{ create_hold: { ok: boolean; error: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'ended-hold-key-00001'
        ) as create_hold
      `;
      expect(endedHold.create_hold.ok).toBe(false);
      expect(endedHold.create_hold.error).toBe("not_on_sale");
      const [endedFree] = await sql<{ free_claim: { ok: boolean; error: string } }[]>`
        select public.free_claim(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '14141414-1414-1414-1414-141414141414'::uuid,
          1, 'Ama Mensah', '+233241234567', 'ended-free-key-0001'
        ) as free_claim
      `;
      expect(endedFree.free_claim.ok).toBe(false);
      expect(endedFree.free_claim.error).toBe("not_on_sale");
      const [cancelled] = await sql<{ free_claim: { ok: boolean; error: string } }[]>`
        select public.free_claim(
          '77777777-7777-7777-7777-777777777777'::uuid,
          '13131313-1313-1313-1313-131313131313'::uuid,
          1, 'Ama Mensah', '+233241234567', 'cancelled-free-key-01'
        ) as free_claim
      `;
      expect(cancelled.free_claim.ok).toBe(false);
      expect(cancelled.free_claim.error).toBe("not_on_sale");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);

  it("extends a hold by five minutes once", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Example Night A', 'example-a', 'published', 'public', true)
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'General', 10000, 5)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; hold_id: string } }[]>`
        select public.create_hold(
          '66666666-6666-6666-6666-666666666666'::uuid,
          '12121212-1212-1212-1212-121212121212'::uuid,
          1, 'extend-hold-key-0001'
        ) as create_hold
      `;
      await sql`update public.ticket_holds set expires_at = now() + interval '90 seconds' where id = ${held.create_hold.hold_id}`;
      const [extended] = await sql<{ extend_hold: { ok: boolean } }[]>`
        select public.extend_hold(${held.create_hold.hold_id}::uuid) as extend_hold
      `;
      const [timing] = await sql<{ minutes: string }[]>`
        select (extract(epoch from (expires_at - now())) / 60)::text as minutes
        from public.ticket_holds where id = ${held.create_hold.hold_id}
      `;
      expect(extended.extend_hold.ok).toBe(true);
      expect(Number(timing.minutes)).toBeGreaterThan(4);
      expect(Number(timing.minutes)).toBeLessThan(6);
      const [path] = await sql<{ cfg: string }[]>`
        select coalesce(array_to_string(p.proconfig, ','), '') as cfg
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'private' and p.proname = 'quote_order_fees'
      `;
      expect(path.cfg).toContain("search_path=");
      expect(path.cfg).not.toContain("search_path=public");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);

  it("blocks a direct status update to published", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      await sql`update public.organizers set payout_ready = false where id = '44444444-4444-4444-4444-444444444444'`;
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, is_example) values
          ('66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444', 'Draft night', 'draft-night', 'draft', true)
      `;
      await expect(
        sql.begin(async (tx) => {
          await tx.unsafe(`set local role service_role`);
          await tx`update public.events set status = 'published' where id = '66666666-6666-6666-6666-666666666666'`;
        }),
      ).rejects.toThrow(/42501|publish/);
      const [still] = await sql<{ status: string }[]>`
        select status from public.events where id = '66666666-6666-6666-6666-666666666666'
      `;
      expect(still.status).toBe("draft");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);

  it("sets an empty search_path on the foundations helper functions", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const rows = await sql<{ proname: string; cfg: string }[]>`
        select p.proname, coalesce(array_to_string(p.proconfig, ','), '') as cfg
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'private'
          and p.proname in (
            'current_profile_id',
            'is_platform_admin',
            'organizer_ids_for_profile',
            'audit_log_insert_svc',
            'sweep_expired_outbox_leases',
            'handle_new_user'
          )
      `;
      expect(rows).toHaveLength(6);
      for (const row of rows) {
        expect(row.cfg, row.proname).toContain("search_path=");
        expect(row.cfg, row.proname).not.toContain("search_path=public");
      }
      const whatsapp = await sql<{ proname: string; cfg: string }[]>`
        select p.proname, coalesce(array_to_string(p.proconfig, ','), '') as cfg
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'private'
          and p.proname in ('whatsapp_catalogue', 'public_event')
      `;
      expect(whatsapp).toHaveLength(2);
      for (const row of whatsapp) {
        expect(row.cfg, row.proname).toContain('search_path=""');
        expect(row.cfg, row.proname).not.toContain("search_path=public");
        expect(row.cfg, row.proname).not.toContain("search_path=pg_catalog");
      }
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);

  it("prices a 50-pack with the ticket fee and adds the tickets only after the stored amount is verified", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedOrganiser(sql);
      const eventId = "66666666-6666-6666-6666-666666666666";
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility, is_example)
        values (${eventId}, '44444444-4444-4444-4444-444444444444', 'Pack night', 'pack-night', 'published', 'public', true)
      `;
      const [started] = await sql<{
        start_pack_payment: { ok: boolean; replay: boolean; reference: string; amount_pesewas: number; booking_fee_pesewas: number; payment_fee_pesewas: number };
      }[]>`
        select private.start_pack_payment(${eventId}::uuid, 50, 'pack-db-key-0000001') as start_pack_payment
      `;
      expect(started.start_pack_payment).toMatchObject({
        ok: true,
        replay: false,
        amount_pesewas: 2856,
        booking_fee_pesewas: 300,
        payment_fee_pesewas: 56,
      });
      const reference = started.start_pack_payment.reference;
      const [pending] = await sql<{ tickets_bought: number; status: string }[]>`
        select tickets_bought, status from public.organizer_free_ticket_packs where payment_reference = ${reference}
      `;
      expect(pending).toEqual({ tickets_bought: 0, status: "pending_payment" });
      await sql`select private.save_pack_authorization(${reference}, 'https://checkout.paystack.com/pack-db')`;
      const [replayPending] = await sql<{ start_pack_payment: { replay: boolean; authorization_url: string | null } }[]>`
        select private.start_pack_payment(${eventId}::uuid, 50, 'pack-db-key-0000001') as start_pack_payment
      `;
      expect(replayPending.start_pack_payment).toMatchObject({
        replay: true,
        reference,
        amount_pesewas: 2856,
        authorization_url: "https://checkout.paystack.com/pack-db",
      });
      const [onePack] = await sql<{ count: string; tickets_bought: number }[]>`
        select count(*)::text as count, coalesce(sum(tickets_bought), 0)::int as tickets_bought
        from public.organizer_free_ticket_packs where event_id = ${eventId}
      `;
      expect(onePack).toEqual({ count: "1", tickets_bought: 0 });

      const [wrong] = await sql<{ mark_pack_paid: { result: string; refund_pesewas?: number } }[]>`
        select private.mark_pack_paid(${reference}, 1, 'GHS') as mark_pack_paid
      `;
      expect(wrong.mark_pack_paid.result).toBe("amount_mismatch");
      expect(wrong.mark_pack_paid.refund_pesewas).toBe(1);
      const [still] = await sql<{ tickets_bought: number }[]>`
        select tickets_bought from public.organizer_free_ticket_packs where payment_reference = ${reference}
      `;
      expect(still.tickets_bought).toBe(0);

      const [paid] = await sql<{ mark_pack_paid: { result: string } }[]>`
        select private.mark_pack_paid(${reference}, 2856, 'GHS') as mark_pack_paid
      `;
      expect(paid.mark_pack_paid.result).toBe("pack_recorded");
      const [again] = await sql<{ mark_pack_paid: { result: string } }[]>`
        select private.mark_pack_paid(${reference}, 2856, 'GHS') as mark_pack_paid
      `;
      expect(again.mark_pack_paid.result).toBe("duplicate_noop");
      const [bought] = await sql<{ tickets_bought: number }[]>`
        select tickets_bought from public.organizer_free_ticket_packs where payment_reference = ${reference}
      `;
      expect(bought.tickets_bought).toBe(50);

      const [replay] = await sql<{ start_pack_payment: { replay: boolean; reference: string; amount_pesewas: number } }[]>`
        select private.start_pack_payment(${eventId}::uuid, 50, 'pack-db-key-0000001') as start_pack_payment
      `;
      expect(replay.start_pack_payment).toMatchObject({ replay: true, reference, amount_pesewas: 2856 });
      const [rows] = await sql<{ count: string }[]>`
        select count(*)::text as count from public.organizer_free_ticket_packs where event_id = ${eventId}
      `;
      expect(rows.count).toBe("1");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);
});
