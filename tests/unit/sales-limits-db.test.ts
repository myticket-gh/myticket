import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/myticket_slice1";
const ORG = "44444444-4444-4444-4444-444444444444";
const ORG_B = "55555555-5555-5555-5555-555555555555";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2";
const USER_ADMIN = "cccccccc-cccc-cccc-cccc-ccccccccccc3";
const USER_OWNER = "dddddddd-dddd-dddd-dddd-ddddddddddd4";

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
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of files) {
    await sql.unsafe(preprocess(name, readFileSync(path.join(dir, name), "utf8")));
  }
}

async function seedPair(sql: postgres.Sql) {
  await sql`
    insert into auth.users (id, email) values
      (${USER_A}::uuid, 'organiser-a@example.test'),
      (${USER_B}::uuid, 'organiser-b@example.test'),
      (${USER_ADMIN}::uuid, 'admin@example.test'),
      (${USER_OWNER}::uuid, 'owner@example.test')
  `;
  const profiles = await sql<{ id: string; user_id: string }[]>`
    select id, user_id from public.profiles
    where user_id in (${USER_A}::uuid, ${USER_B}::uuid, ${USER_ADMIN}::uuid, ${USER_OWNER}::uuid)
  `;
  const profile = (userId: string) => profiles.find((row) => row.user_id === userId)!.id;
  await sql`
    update public.profiles set is_platform_owner = true where user_id = ${USER_OWNER}::uuid
  `;
  await sql`
    insert into public.admin_allowlist (profile_id) values
      (${profile(USER_ADMIN)}::uuid),
      (${profile(USER_OWNER)}::uuid)
  `;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready) values
      (${ORG}::uuid, ${profile(USER_A)}::uuid, 'limit-a', 'Limit A', 300000, false),
      (${ORG_B}::uuid, ${profile(USER_B)}::uuid, 'limit-b', 'Limit B', 300000, false)
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role) values
      (${ORG}::uuid, ${profile(USER_A)}::uuid, 'owner'),
      (${ORG_B}::uuid, ${profile(USER_B)}::uuid, 'owner')
  `;
  return { profile };
}

async function asUser<T>(sql: postgres.Sql, userId: string, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  const result = await sql.begin(async (tx) => {
    await tx.unsafe(`select set_config('request.jwt.claim.sub', '${userId}', true)`);
    await tx.unsafe(
      `select set_config('request.jwt.claims', '{"aal":"aal2","sub":"${userId}"}', true)`,
    );
    await tx.unsafe(`set local role authenticated`);
    return fn(tx);
  });
  return result as T;
}

function pgError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function blockReason(sql: postgres.Sql, eventId: string): Promise<string> {
  try {
    const [row] = await sql<{ clean_event_block: string }[]>`
      select public.clean_event_block(${eventId}::uuid) as clean_event_block
    `;
    return row.clean_event_block;
  } catch (error) {
    return pgError(error);
  }
}

async function hold(sql: postgres.Sql, eventId: string, tierId: string, key: string) {
  const [row] = await sql<{ create_hold: { ok: boolean; error?: string } }[]>`
    select public.create_hold(${eventId}::uuid, ${tierId}::uuid, 1, ${key}) as create_hold
  `;
  return row.create_hold;
}

async function addEvent(
  sql: postgres.Sql,
  input: { id: string; slug: string; price: number; quantity: number; org?: string },
) {
  // Sales are recorded while the event is still on sale. The closed-sale trigger
  // refuses a paid order on an event that has already ended.
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility)
    values (
      ${input.id}::uuid,
      ${input.org ?? ORG}::uuid,
      ${input.slug},
      ${input.slug},
      'published'::public.event_status,
      'public'
    )
  `;
  const tierId = crypto.randomUUID();
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values (${tierId}::uuid, ${input.id}::uuid, 'General', ${input.price}, ${input.quantity})
  `;
  return tierId;
}

async function closeEvent(sql: postgres.Sql, eventId: string, status: string, ends: string) {
  await sql`
    update public.events
    set status = ${status}::public.event_status, ends_at = ${ends}::timestamptz
    where id = ${eventId}::uuid
  `;
}

async function payFace(sql: postgres.Sql, eventId: string, tierId: string, face: number, phone = "+233240000099") {
  const [order] = await sql<{ id: string }[]>`
    insert into public.orders (organizer_id, event_id, status, buyer_phone, currency, face_value_pesewas, ticket_pesewas)
    values (${ORG}::uuid, ${eventId}::uuid, 'paid', ${phone}, 'GHS', ${face}, ${face})
    returning id
  `;
  await sql`
    insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
    values (${order.id}::uuid, ${tierId}::uuid, 1, ${face}, 1, ${face})
  `;
  return order.id;
}

async function admit(sql: postgres.Sql, orderId: string, count: number, admitted: boolean, countsAsQr: boolean) {
  for (let index = 0; index < count; index += 1) {
    const [ticket] = await sql<{ id: string }[]>`
      insert into public.tickets (order_id) values (${orderId}::uuid) returning id
    `;
    await sql`
      insert into public.ticket_scans (ticket_id, admitted, counts_as_qr, method)
      values (${ticket.id}::uuid, ${admitted}, ${countsAsQr}, ${countsAsQr ? "qr" : "manual"})
    `;
  }
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("sales limits", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("sales limits", fn);
}

suite(() => {
  it("refuses an organiser member update of sales_cap_pesewas and payout_ready", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      let rejected = false;
      try {
        await asUser(sql, USER_A, async (tx) => {
          await tx`
            update public.organizers
            set sales_cap_pesewas = 99999999, payout_ready = true
            where id = ${ORG}::uuid
          `;
        });
      } catch {
        rejected = true;
      }
      const [row] = await sql<{ sales_cap_pesewas: number; payout_ready: boolean }[]>`
        select sales_cap_pesewas, payout_ready from public.organizers where id = ${ORG}::uuid
      `;
      expect(rejected || row.sales_cap_pesewas === 300000).toBe(true);
      expect(row.sales_cap_pesewas).toBe(300000);
      expect(row.payout_ready).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("lets exactly 50 concurrent buyers fill a graduated event cap and no more", async () => {
    const sql = postgres(databaseUrl!, { max: 60 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const cleanTier = await addEvent(sql, { id: "11111111-1111-1111-1111-111111111111", slug: "clean-night", price: 50000, quantity: 5 });
      const orderId = await payFace(sql, "11111111-1111-1111-1111-111111111111", cleanTier, 50000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "11111111-1111-1111-1111-111111111111", "ended", past);
      const live = "22222222-2222-2222-2222-222222222222";
      const tier = await addEvent(sql, { id: live, slug: "live-night", price: 20000, quantity: 60 });
      const results = await Promise.all(
        Array.from({ length: 50 }, (_, index) => hold(sql, live, tier, `cap-race-${String(index).padStart(8, "0")}`)),
      );
      const oks = results.filter((row) => row.ok).length;
      const tally: Record<string, number> = {};
      for (const row of results) {
        const key = row.ok ? "ok" : row.error ?? "unknown";
        tally[key] = (tally[key] ?? 0) + 1;
      }
      expect(oks, JSON.stringify(tally)).toBe(50);
      const extra = await hold(sql, live, tier, "cap-race-extra-0001");
      expect(extra.ok).toBe(false);
      expect(extra.error).toBe("sales_cap");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 60_000);

  it("counts a new organiser total across events, using post-coupon face value", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const tierA = await addEvent(sql, { id: "aaaaaaaa-1111-1111-1111-111111111111", slug: "event-a", price: 10000, quantity: 40 });
      const tierB = await addEvent(sql, { id: "bbbbbbbb-1111-1111-1111-111111111111", slug: "event-b", price: 10000, quantity: 40 });
      await payFace(sql, "aaaaaaaa-1111-1111-1111-111111111111", tierA, 200000);
      const first = await hold(sql, "bbbbbbbb-1111-1111-1111-111111111111", tierB, "cap-cross-event-0001");
      expect(first.ok, JSON.stringify(first)).toBe(true);
      await sql`
        update public.orders set face_value_pesewas = 100000, ticket_pesewas = 100000
        where event_id = 'bbbbbbbb-1111-1111-1111-111111111111' and status = 'held'
      `;
      const second = await hold(sql, "bbbbbbbb-1111-1111-1111-111111111111", tierB, "cap-cross-event-0002");
      expect(second.error).toBe("sales_cap");
      const [pub] = await sql<{ public_event: { cap_blocked: boolean } }[]>`
        select public.public_event('event-a', null) as public_event
      `;
      expect(pub.public_event.cap_blocked).toBe(true);
      expect(JSON.stringify(pub.public_event)).not.toContain("300000");
      expect(pub.public_event).not.toHaveProperty("cap_pesewas");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("gives each event its own cap after one clean event", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const cleanTier = await addEvent(sql, { id: "11111111-1111-1111-1111-111111111112", slug: "graduated", price: 280000, quantity: 2 });
      const orderId = await payFace(sql, "11111111-1111-1111-1111-111111111112", cleanTier, 280000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "11111111-1111-1111-1111-111111111112", "ended", past);
      const tier = await addEvent(sql, { id: "22222222-2222-2222-2222-222222222223", slug: "second-event", price: 30000, quantity: 5 });
      const next = await hold(sql, "22222222-2222-2222-2222-222222222223", tier, "cap-per-event-00001");
      expect(next.error ?? "ok").toBe("ok");
      expect(next.ok).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not treat an event as clean when paid sales are under GH¢500", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const tier = await addEvent(sql, { id: "13131313-1313-1313-1313-131313131313", slug: "under-500", price: 49900, quantity: 2 });
      const orderId = await payFace(sql, "13131313-1313-1313-1313-131313131313", tier, 49900);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "13131313-1313-1313-1313-131313131313", "ended", past);
      expect(await blockReason(sql, "13131313-1313-1313-1313-131313131313")).toBe("under_500");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not treat an event as clean with fewer than 20 admitted QR scans", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const tier = await addEvent(sql, { id: "14141414-1414-1414-1414-141414141414", slug: "under-qr", price: 50000, quantity: 2 });
      const orderId = await payFace(sql, "14141414-1414-1414-1414-141414141414", tier, 50000);
      await admit(sql, orderId, 19, true, true);
      await closeEvent(sql, "14141414-1414-1414-1414-141414141414", "ended", past);
      expect(await blockReason(sql, "14141414-1414-1414-1414-141414141414")).toBe("under_20_qr");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not treat a cancelled event as clean", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const tier = await addEvent(sql, { id: "15151515-1515-1515-1515-151515151515", slug: "cancelled-night", price: 50000, quantity: 2 });
      const orderId = await payFace(sql, "15151515-1515-1515-1515-151515151515", tier, 50000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "15151515-1515-1515-1515-151515151515", "cancelled", past);
      expect(await blockReason(sql, "15151515-1515-1515-1515-151515151515")).toBe("cancelled");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not treat an event as clean while a refund is still open", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const tier = await addEvent(sql, { id: "16161616-1616-1616-1616-161616161616", slug: "open-refund", price: 50000, quantity: 2 });
      const orderId = await payFace(sql, "16161616-1616-1616-1616-161616161616", tier, 50000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "16161616-1616-1616-1616-161616161616", "ended", past);
      await sql.unsafe(`alter table public.refunds disable trigger ledger_refund_recorded`);
      await sql`
        insert into public.refunds (order_id, amount_pesewas, reason, status)
        values (${orderId}::uuid, 50000, 'late', 'recorded')
      `;
      await sql.unsafe(`alter table public.refunds enable trigger ledger_refund_recorded`);
      expect(await blockReason(sql, "16161616-1616-1616-1616-161616161616")).toBe("open_refund");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not treat an event as clean before 72 hours after ends_at", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const tier = await addEvent(sql, { id: "17171717-1717-1717-1717-171717171717", slug: "too-soon", price: 50000, quantity: 2 });
      const orderId = await payFace(sql, "17171717-1717-1717-1717-171717171717", tier, 50000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "17171717-1717-1717-1717-171717171717", "ended", recent);
      expect(await blockReason(sql, "17171717-1717-1717-1717-171717171717")).toBe("too_soon");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("counts only admitted scans with counts_as_qr", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const cleanTier = await addEvent(sql, { id: "18181818-1818-1818-1818-181818181818", slug: "manual-scans", price: 280000, quantity: 2 });
      const orderId = await payFace(sql, "18181818-1818-1818-1818-181818181818", cleanTier, 280000);
      await admit(sql, orderId, 20, true, false);
      await closeEvent(sql, "18181818-1818-1818-1818-181818181818", "ended", past);
      const tier = await addEvent(sql, { id: "19191919-1919-1919-1919-191919191919", slug: "after-manual", price: 30000, quantity: 5 });
      const blocked = await hold(sql, "19191919-1919-1919-1919-191919191919", tier, "cap-manual-scans-001");
      expect(blocked.error).toBe("sales_cap");
      await sql`
        update public.ticket_scans set counts_as_qr = true, method = 'qr'
        where ticket_id in (select id from public.tickets where order_id = ${orderId}::uuid)
      `;
      const opened = await hold(sql, "19191919-1919-1919-1919-191919191919", tier, "cap-qr-scans-000001");
      expect(opened.ok, JSON.stringify(opened)).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not pause a free-only event when the organiser is at the paid cap", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const paidTier = await addEvent(sql, { id: "21212121-2121-2121-2121-212121212121", slug: "paid-full", price: 300000, quantity: 2 });
      await payFace(sql, "21212121-2121-2121-2121-212121212121", paidTier, 300000);
      await addEvent(sql, { id: "23232323-2323-2323-2323-232323232323", slug: "free-only", price: 0, quantity: 20 });
      const [free] = await sql<{ public_event: { cap_blocked?: boolean } }[]>`
        select public.public_event('free-only', null) as public_event
      `;
      expect(free.public_event.cap_blocked).toBe(false);
      expect(JSON.stringify(free.public_event)).not.toContain("300000");
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const freeTier = await addEvent(sql, { id: "24242424-2424-2424-2424-242424242424", slug: "free-ended", price: 0, quantity: 30 });
      const orderId = await payFace(sql, "24242424-2424-2424-2424-242424242424", freeTier, 0);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "24242424-2424-2424-2424-242424242424", "ended", past);
      expect(await blockReason(sql, "24242424-2424-2424-2424-242424242424")).toBe("free");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("lets an organiser submit one pending request and an admin decide it", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      await addEvent(sql, { id: "31313131-3131-3131-3131-313131313131", slug: "ask-more", price: 10000, quantity: 10 });
      let submitted: { ok?: boolean; error?: string; id?: string } = {};
      try {
        submitted = await asUser(sql, USER_A, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; error?: string; id?: string } }[]>`
            select public.submit_limit_request(
              '31313131-3131-3131-3131-313131313131'::uuid, 1000000, 'Need a larger room'
            ) as result
          `;
          return row.result;
        });
      } catch (error) {
        submitted = { ok: false, error: pgError(error) };
      }
      expect(submitted.ok, JSON.stringify(submitted)).toBe(true);
      let second: { ok?: boolean; error?: string } = {};
      try {
        second = await asUser(sql, USER_A, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
            select public.submit_limit_request(
              '31313131-3131-3131-3131-313131313131'::uuid, 500000, 'Again'
            ) as result
          `;
          return row.result;
        });
      } catch (error) {
        second = { ok: false, error: pgError(error) };
      }
      expect(second.error).toBe("already_pending");
      const requestId = submitted.id ?? "00000000-0000-0000-0000-000000000000";
      let decided: { ok?: boolean; error?: string } = {};
      try {
        decided = await asUser(sql, USER_OWNER, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
            select public.decide_limit_request(${requestId}::uuid, true) as result
          `;
          return row.result;
        });
      } catch (error) {
        decided = { ok: false, error: pgError(error) };
      }
      expect(decided.ok, JSON.stringify(decided)).toBe(true);
      const [audit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action = 'limit_request.decide'
      `;
      expect(audit.n).toBe(1);
      const [mail] = await sql<{ n: number; whatsapp: number }[]>`
        select
          count(*) filter (where channel = 'email' and template_id = 'limit_decision')::int as n,
          count(*) filter (where channel = 'whatsapp')::int as whatsapp
        from public.outbox_messages
        where template_id = 'limit_decision' or payload::text like '%limit_decision%'
      `;
      expect(mail.n).toBe(1);
      expect(mail.whatsapp).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("refuses a raise above GH¢10,000 unless the platform owner decides", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      await addEvent(sql, { id: "32323232-3232-3232-3232-323232323232", slug: "big-ask", price: 10000, quantity: 10 });
      let submitted: { ok?: boolean; id?: string; error?: string } = {};
      try {
        submitted = await asUser(sql, USER_A, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; id?: string; error?: string } }[]>`
            select public.submit_limit_request(
              '32323232-3232-3232-3232-323232323232'::uuid, 2500000, 'Stadium show'
            ) as result
          `;
          return row.result;
        });
      } catch (error) {
        submitted = { ok: false, error: pgError(error) };
      }
      let staff: { ok?: boolean; error?: string } = {};
      try {
        staff = await asUser(sql, USER_ADMIN, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
            select public.decide_limit_request(${submitted.id ?? "00000000-0000-0000-0000-000000000000"}::uuid, true) as result
          `;
          return row.result;
        });
      } catch (error) {
        staff = { ok: false, error: pgError(error) };
      }
      expect(staff.error, JSON.stringify(staff)).toBe("owner_only");
      const [leftPending] = await sql<{ status: string }[]>`
        select status from public.limit_requests
        where id = ${submitted.id ?? "00000000-0000-0000-0000-000000000000"}::uuid
      `;
      expect(leftPending.status).toBe("pending");
      const [staffAudit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action = 'limit_request.decide'
      `;
      expect(staffAudit.n).toBe(0);
      const [staffMail] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'limit_decision'
      `;
      expect(staffMail.n).toBe(0);
      let owner: { ok?: boolean; error?: string } = {};
      try {
        owner = await asUser(sql, USER_OWNER, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
            select public.decide_limit_request(${submitted.id ?? "00000000-0000-0000-0000-000000000000"}::uuid, true) as result
          `;
          return row.result;
        });
      } catch (error) {
        owner = { ok: false, error: pgError(error) };
      }
      expect(owner.ok, JSON.stringify(owner)).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("hides another organiser's limit request", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      await addEvent(sql, { id: "33333333-3333-3333-3333-333333333333", slug: "private-ask", price: 10000, quantity: 5 });
      try {
        await asUser(sql, USER_A, async (tx) => {
          await tx`
            select public.submit_limit_request(
              '33333333-3333-3333-3333-333333333333'::uuid, 500000, 'Ours'
            )
          `;
        });
      } catch {
        // The request RPC is missing until the fix. The read below still has to stay empty.
      }
      let seen = { n: -1, error: "" };
      try {
        seen = await asUser(sql, USER_B, async (tx) => {
          const [row] = await tx<{ n: number }[]>`
            select count(*)::int as n from public.limit_requests
          `;
          return { n: row.n, error: "" };
        });
      } catch (error) {
        seen = { n: -1, error: pgError(error) };
      }
      expect(seen.error, seen.error).toBe("");
      expect(seen.n).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("refuses an 11th paid ticket for the same phone on the web and WhatsApp payment path", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const tier = await addEvent(sql, { id: "41414141-4141-4141-4141-414141414141", slug: "phone-cap", price: 1000, quantity: 30 });
      const [order] = await sql<{ id: string }[]>`
        insert into public.orders (organizer_id, event_id, status, buyer_phone, currency, face_value_pesewas, ticket_pesewas)
        values (${ORG}::uuid, '41414141-4141-4141-4141-414141414141'::uuid, 'paid', '+233241111111', 'GHS', 10000, 10000)
        returning id
      `;
      await sql`
        insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
        values (${order.id}::uuid, ${tier}::uuid, 10, 1000, 1, 10000)
      `;
      const held = await hold(sql, "41414141-4141-4141-4141-414141414141", tier, "phone-cap-hold-0001");
      expect(held.ok, JSON.stringify(held)).toBe(true);
      const heldOrderId = (held as { order_id?: string }).order_id ?? "00000000-0000-0000-0000-000000000000";
      const [attempt] = await sql<{ create_payment_attempt: { ok: boolean; error?: string } }[]>`
        select public.create_payment_attempt(
          ${heldOrderId}::uuid,
          'phone-pay-00000001', 'momo', 'mtn', 'Ama Mensah', '+233241111111', 'ama@example.test'
        ) as create_payment_attempt
      `;
      expect(attempt.create_payment_attempt.error).toBe("phone_limit");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("shows used above the limit when a late payment crossed it", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const tier = await addEvent(sql, { id: "51515151-5151-5151-5151-515151515151", slug: "over-cap", price: 400000, quantity: 2 });
      await payFace(sql, "51515151-5151-5151-5151-515151515151", tier, 400000);
      let meter: { used_pesewas?: number; cap_pesewas?: number; over?: boolean; error?: string } = {};
      try {
        const [row] = await sql<{ organizer_limit_meter: { used_pesewas?: number; cap_pesewas?: number; over?: boolean } }[]>`
          select public.organizer_limit_meter(${ORG}::uuid) as organizer_limit_meter
        `;
        meter = row.organizer_limit_meter;
      } catch (error) {
        meter = { error: pgError(error) };
      }
      expect(meter.used_pesewas, JSON.stringify(meter)).toBe(400000);
      expect(meter.cap_pesewas).toBe(300000);
      expect(meter.over).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("ignores disputes until slices 011 and 014 and still returns ok when every other clean rule passes", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const tier = await addEvent(sql, { id: "61616161-6161-6161-6161-616161616161", slug: "no-dispute-table", price: 50000, quantity: 2 });
      const orderId = await payFace(sql, "61616161-6161-6161-6161-616161616161", tier, 50000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "61616161-6161-6161-6161-616161616161", "ended", past);
      expect(await blockReason(sql, "61616161-6161-6161-6161-616161616161")).toBe("ok");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not keep a sales cap a member sets while creating an event", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const eventId = "71717171-7171-7171-7171-717171717171";
      let insertError = "";
      try {
        await asUser(sql, USER_A, async (tx) => {
          await tx`
            insert into public.events (id, organizer_id, title, slug, status, visibility, sales_cap_pesewas)
            values (
              ${eventId}::uuid, ${ORG}::uuid, 'Self set', 'self-set-cap',
              'draft'::public.event_status, 'public', 50000000
            )
          `;
        });
      } catch (error) {
        insertError = pgError(error);
      }
      expect(insertError, insertError).toBe("");
      const [stored] = await sql<{ sales_cap_pesewas: number | null }[]>`
        select sales_cap_pesewas from public.events where id = ${eventId}::uuid
      `;
      expect(stored, "event row").toBeTruthy();
      expect(stored.sales_cap_pesewas).toBeNull();

      const tierId = crypto.randomUUID();
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
        values (${tierId}::uuid, ${eventId}::uuid, 'General', 150000, 20)
      `;
      await sql`
        update public.events set status = 'published'::public.event_status where id = ${eventId}::uuid
      `;
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const cleanTier = await addEvent(sql, {
        id: "72727272-7272-7272-7272-727272727272",
        slug: "clean-before-self-set",
        price: 50000,
        quantity: 2,
      });
      const orderId = await payFace(sql, "72727272-7272-7272-7272-727272727272", cleanTier, 50000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "72727272-7272-7272-7272-727272727272", "ended", past);
      const [held] = await sql<{ create_hold: { ok: boolean; error?: string } }[]>`
        select public.create_hold(${eventId}::uuid, ${tierId}::uuid, 10, 'cap-insert-bypass01') as create_hold
      `;
      expect(held.create_hold.error ?? "ok", JSON.stringify(held.create_hold)).toBe("sales_cap");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not keep a sales cap or payout_ready a member sets while creating an organiser", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const [profile] = await sql<{ id: string }[]>`
        select id from public.profiles where user_id = ${USER_A}::uuid
      `;
      const orgId = "73737373-7373-7373-7373-737373737373";
      let insertError = "";
      try {
        await asUser(sql, USER_A, async (tx) => {
          await tx`
            insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready)
            values (${orgId}::uuid, ${profile.id}::uuid, 'self-cap-org', 'Self cap', 999999999, true)
          `;
        });
      } catch (error) {
        insertError = pgError(error);
      }
      expect(insertError, insertError).toBe("");
      const [row] = await sql<{ sales_cap_pesewas: number; payout_ready: boolean }[]>`
        select sales_cap_pesewas, payout_ready from public.organizers where id = ${orgId}::uuid
      `;
      expect(row.sales_cap_pesewas).toBe(300000);
      expect(row.payout_ready).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not approve a request that is not higher than the cap already in force", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const cleanTier = await addEvent(sql, {
        id: "74747474-7474-7474-7474-747474747474",
        slug: "clean-before-shrink",
        price: 50000,
        quantity: 2,
      });
      const orderId = await payFace(sql, "74747474-7474-7474-7474-747474747474", cleanTier, 50000);
      await admit(sql, orderId, 20, true, true);
      await closeEvent(sql, "74747474-7474-7474-7474-747474747474", "ended", past);
      const eventId = "75757575-7575-7575-7575-757575757575";
      await addEvent(sql, { id: eventId, slug: "shrink-ask", price: 10000, quantity: 5 });
      const [pending] = await sql<{ id: string }[]>`
        insert into public.limit_requests (organizer_id, event_id, asked_pesewas, note)
        values (${ORG}::uuid, ${eventId}::uuid, 500000, 'Lower than the event default')
        returning id
      `;
      let decided: { ok?: boolean; error?: string } = {};
      try {
        decided = await asUser(sql, USER_OWNER, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
            select public.decide_limit_request(${pending.id}::uuid, true) as result
          `;
          return row.result;
        });
      } catch (error) {
        decided = { ok: false, error: pgError(error) };
      }
      expect(decided.error, JSON.stringify(decided)).toBe("not_a_raise");
      const [cap] = await sql<{ sales_cap_pesewas: number | null }[]>`
        select sales_cap_pesewas from public.events where id = ${eventId}::uuid
      `;
      expect(cap.sales_cap_pesewas).toBeNull();
      const [still] = await sql<{ status: string }[]>`
        select status from public.limit_requests where id = ${pending.id}::uuid
      `;
      expect(still.status).toBe("pending");
      const otherId = "76767676-7676-7676-7676-767676767676";
      await addEvent(sql, { id: otherId, slug: "shrink-submit", price: 10000, quantity: 5 });
      let submitted: { ok?: boolean; error?: string } = {};
      try {
        submitted = await asUser(sql, USER_A, async (tx) => {
          const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
            select public.submit_limit_request(${otherId}::uuid, 500000, 'Lower than the event default') as result
          `;
          return row.result;
        });
      } catch (error) {
        submitted = { ok: false, error: pgError(error) };
      }
      expect(submitted.error, JSON.stringify(submitted)).toBe("not_a_raise");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not let a platform admin mark their own profile as the platform owner", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      let updateError = "";
      try {
        await asUser(sql, USER_ADMIN, async (tx) => {
          await tx`
            update public.profiles set is_platform_owner = true where user_id = ${USER_ADMIN}::uuid
          `;
        });
      } catch (error) {
        updateError = pgError(error);
      }
      const [row] = await sql<{ is_platform_owner: boolean }[]>`
        select is_platform_owner from public.profiles where user_id = ${USER_ADMIN}::uuid
      `;
      expect(row.is_platform_owner, updateError).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("refuses a password-only admin session that tries to raise a sales cap", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const eventId = "81818181-8181-8181-8181-818181818181";
      await addEvent(sql, { id: eventId, slug: "aal1-raise", price: 10000, quantity: 5 });
      const submitted = await asUser(sql, USER_A, async (tx) => {
        const [row] = await tx<{ result: { ok?: boolean; id?: string; error?: string } }[]>`
          select public.submit_limit_request(${eventId}::uuid, 500000, 'Needs a higher limit') as result
        `;
        return row.result;
      });
      const requestId = submitted.id ?? "00000000-0000-0000-0000-000000000000";
      let decided: { ok?: boolean; error?: string } = {};
      try {
        decided = await sql.begin(async (tx) => {
          await tx.unsafe(`select set_config('request.jwt.claim.sub', '${USER_ADMIN}', true)`);
          await tx.unsafe(
            `select set_config('request.jwt.claims', '{"aal":"aal1","sub":"${USER_ADMIN}"}', true)`,
          );
          await tx.unsafe(`set local role authenticated`);
          const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
            select public.decide_limit_request(${requestId}::uuid, true) as result
          `;
          return row.result;
        });
      } catch (error) {
        decided = { ok: false, error: pgError(error) };
      }
      expect(decided.error, JSON.stringify(decided)).toBe("mfa_required");
      const [cap] = await sql<{ sales_cap_pesewas: number }[]>`
        select sales_cap_pesewas from public.organizers where id = ${ORG}::uuid
      `;
      expect(cap.sales_cap_pesewas).toBe(300000);
      const [audit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action = 'limit_request.decide'
      `;
      expect(audit.n).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("counts a pending paid order toward the 10 tickets a phone can hold, including a free claim", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seedPair(sql);
      const eventId = "82828282-8282-8282-8282-828282828282";
      const paidTier = await addEvent(sql, { id: eventId, slug: "phone-and-free", price: 100, quantity: 30 });
      const freeTier = crypto.randomUUID();
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
        values (${freeTier}::uuid, ${eventId}::uuid, 'Free', 0, 30)
      `;
      const [held] = await sql<{ create_hold: { ok: boolean; error?: string; order_id?: string } }[]>`
        select public.create_hold(${eventId}::uuid, ${paidTier}::uuid, 10, 'phone-gap-hold-0001') as create_hold
      `;
      expect(held.create_hold.ok, JSON.stringify(held.create_hold)).toBe(true);
      const orderId = held.create_hold.order_id ?? "00000000-0000-0000-0000-000000000000";
      const [attempt] = await sql<{ create_payment_attempt: { ok: boolean; error?: string } }[]>`
        select public.create_payment_attempt(
          ${orderId}::uuid,
          'phone-gap-pay-00001', 'momo', 'mtn', 'Ama Mensah', '+233240000010', 'ama@example.test'
        ) as create_payment_attempt
      `;
      expect(attempt.create_payment_attempt.ok, JSON.stringify(attempt.create_payment_attempt)).toBe(true);
      const [claimed] = await sql<{ free_claim: { ok: boolean; error?: string } }[]>`
        select public.free_claim(
          ${eventId}::uuid,
          ${freeTier}::uuid,
          1,
          'Ama Mensah',
          '+233240000010',
          'phone-gap-free-0001'
        ) as free_claim
      `;
      expect(claimed.free_claim.error, JSON.stringify(claimed.free_claim)).toBe("phone_limit");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });
});
