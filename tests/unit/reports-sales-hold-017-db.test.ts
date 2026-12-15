import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { describe, expect, it } from "vitest";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/postgres";
const ORG = "44444444-4444-4444-4444-444444444444";
const ORG_B = "55555555-5555-4555-8555-555555555555";
const EVENT = "11111111-1111-4111-8111-111111111111";
const EVENT_B = "11111111-1111-4111-8111-111111111112";
const TIER = "22222222-2222-4222-8222-222222222222";
const TIER_B = "22222222-2222-4222-8222-222222222223";
const TIER_FREE = "22222222-2222-4222-8222-222222222224";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const USER_ADMIN = "cccccccc-cccc-cccc-cccc-ccccccccccc3";
const USER_OWNER = "dddddddd-dddd-dddd-dddd-ddddddddddd4";

type Json = { ok?: boolean; error?: string; id?: string; changed?: boolean; status?: string };

function localUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.replace(/^postgresql:/, "postgres:"));
    if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) return null;
    return raw;
  } catch {
    return null;
  }
}

function preprocess(name: string, source: string): string {
  if (!name.includes("20251201000006")) return source;
  return source
    .replace(/create extension if not exists pg_cron with schema extensions;/g, "select 1;")
    .replace(/do \$net\$[\s\S]*?\$net\$;/g, "select 1;");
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

async function seed(sql: postgres.Sql) {
  await sql`
    insert into auth.users (id, email) values
      (${USER_A}::uuid, 'organiser-a@example.test'),
      (${USER_ADMIN}::uuid, 'admin@example.test'),
      (${USER_OWNER}::uuid, 'owner@example.test')
  `;
  await sql`update public.profiles set is_platform_owner = true where user_id = ${USER_OWNER}::uuid`;
  const profiles = await sql<{ id: string; user_id: string }[]>`
    select id, user_id from public.profiles
    where user_id in (${USER_A}::uuid, ${USER_ADMIN}::uuid, ${USER_OWNER}::uuid)
  `;
  const profile = (userId: string) => profiles.find((row) => row.user_id === userId)!.id;
  await sql`
    insert into public.admin_allowlist (profile_id) values
      (${profile(USER_ADMIN)}::uuid),
      (${profile(USER_OWNER)}::uuid)
  `;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready)
    values
      (${ORG}::uuid, ${profile(USER_A)}::uuid, 'limit-a', 'Limit A', 300000, false),
      (${ORG_B}::uuid, ${profile(USER_A)}::uuid, 'limit-b', 'Limit B', 300000, false)
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    values (${ORG}::uuid, ${profile(USER_A)}::uuid, 'owner')
  `;
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility)
    values
      (${EVENT}::uuid, ${ORG}::uuid, 'Ask night', 'ask-night', 'published'::public.event_status, 'public'),
      (${EVENT_B}::uuid, ${ORG}::uuid, 'Other night', 'other-night', 'published'::public.event_status, 'public')
  `;
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values
      (${TIER}::uuid, ${EVENT}::uuid, 'General', 1000, 100),
      (${TIER_B}::uuid, ${EVENT_B}::uuid, 'General', 1000, 100),
      (${TIER_FREE}::uuid, ${EVENT}::uuid, 'Free', 0, 100)
  `;
}

async function asUser<T>(sql: postgres.Sql, userId: string, aal: string, fn: (tx: postgres.TransactionSql) => Promise<T>) {
  return sql.begin(async (tx) => {
    await tx.unsafe(`select set_config('request.jwt.claim.sub', '${userId}', true)`);
    await tx.unsafe(`select set_config('request.jwt.claims', '{"aal":"${aal}","sub":"${userId}"}', true)`);
    await tx.unsafe(`set local role authenticated`);
    return fn(tx);
  });
}

async function fileReport(
  sql: postgres.Sql | postgres.TransactionSql,
  eventId: string | null,
  type: string,
  details: string,
  contact: string | null,
) {
  const [row] = await sql<{ result: Json }[]>`
    select public.submit_event_report(${eventId}::uuid, ${type}::text, ${details}::text, ${contact}::text) as result
  `;
  return row.result;
}

const databaseUrl = localUrl(url);
const readyDb = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !readyDb) {
    describe("017 reports and sales holds", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(readyDb, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!readyDb)("017 reports and sales holds", fn);
}

suite(() => {
  it("lets a visitor file each report type, and refuses a draft, a missing event, or blank details", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const draft = "11111111-1111-4111-8111-111111111113";
      const past = "11111111-1111-4111-8111-111111111114";
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility)
        values
          (${draft}::uuid, ${ORG}::uuid, 'Draft', 'draft-night', 'draft'::public.event_status, 'public'),
          (${past}::uuid, ${ORG}::uuid, 'Over', 'over-night', 'cancelled'::public.event_status, 'public')
      `;
      const before = await sql<{ n: number }[]>`select count(*)::int as n from public.reports`;
      for (const type of ["scam", "pay_outside", "didnt_happen"]) {
        const filed = await fileReport(sql, EVENT, type, `Details for ${type}`, type === "scam" ? null : "reach me later");
        expect(filed.ok, JSON.stringify(filed)).toBe(true);
      }
      const rows = await sql<{ report_type: string; status: string; contact: string | null }[]>`
        select report_type, status, contact from public.reports order by report_type
      `;
      expect(rows.map((row) => row.status)).toEqual(["open", "open", "open"]);
      expect(rows.map((row) => row.report_type).sort()).toEqual(["didnt_happen", "pay_outside", "scam"]);
      expect(rows.find((row) => row.report_type === "scam")?.contact).toBeNull();
      const missing = await fileReport(sql, "11111111-1111-4111-8111-111111111199", "scam", "Nope", null);
      const drafted = await fileReport(sql, draft, "scam", "Nope", null);
      const blank = await fileReport(sql, EVENT, "scam", "   ", null);
      expect(missing.ok).toBe(false);
      expect(drafted.ok).toBe(false);
      expect(blank.ok).toBe(false);
      const after = await sql<{ n: number }[]>`select count(*)::int as n from public.reports`;
      expect(after[0].n).toBe(before[0].n + 3);
      const ended = await fileReport(sql, past, "didnt_happen", "It was cancelled and did not happen.", null);
      expect(ended.ok, JSON.stringify(ended)).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("refuses an organiser-level report with no event", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      let inserted = false;
      try {
        await sql`insert into public.reports (id) values ('99999999-9999-4999-8999-999999999999'::uuid)`;
        inserted = true;
      } catch {
        inserted = false;
      }
      expect(inserted).toBe(false);
      const filed = await fileReport(sql, null, "scam", "No event", null);
      expect(filed.ok).toBe(false);
      const [count] = await sql<{ n: number }[]>`select count(*)::int as n from public.reports`;
      expect(count.n).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("keeps two reports open until an owner with aal2 and a reason closes one", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const first = await fileReport(sql, EVENT, "scam", "First report details", null);
      const second = await fileReport(sql, EVENT, "pay_outside", "Second report details", null);
      expect(first.ok && second.ok).toBe(true);
      const firstId = first.id ?? "";
      const secondId = second.id ?? "";
      const password = await asUser(sql, USER_OWNER, "aal1", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.resolve_event_report(${firstId}::uuid, 'closed'::text, 'Looked at it'::text) as result
        `;
        return row.result;
      });
      expect(password.error).toBe("mfa_required");
      let anonDenied = false;
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(`set local role anon`);
          await tx`select public.resolve_event_report(${firstId}::uuid, 'closed'::text, 'no'::text)`;
        });
      } catch {
        anonDenied = true;
      }
      expect(anonDenied).toBe(true);
      const closed = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.resolve_event_report(${firstId}::uuid, 'closed'::text, 'Not this event'::text) as result
        `;
        return row.result;
      });
      expect(closed.ok).toBe(true);
      const again = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.resolve_event_report(${firstId}::uuid, 'closed'::text, 'Not this event'::text) as result
        `;
        return row.result;
      });
      expect(again.ok).toBe(true);
      expect(again.changed).toBe(false);
      const open = await sql<{ status: string }[]>`
        select status from public.reports where id = ${secondId}::uuid
      `;
      const shut = await sql<{ status: string }[]>`
        select status from public.reports where id = ${firstId}::uuid
      `;
      expect(open[0].status).toBe("open");
      expect(shut[0].status).toBe("closed");
      const [audit] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action = 'report.resolve'
      `;
      expect(audit.n).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("sets and lifts organiser and event holds without writing a payout freeze", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const [owner] = await sql<{ id: string }[]>`
        select id from public.profiles where user_id = ${USER_OWNER}::uuid
      `;
      await sql`
        insert into public.payout_freezes (organizer_id, reason, frozen_by)
        values (${ORG}::uuid, 'payout only', ${owner.id}::uuid)
      `;
      const setOrg = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.set_sales_hold(${ORG}::uuid, null::uuid, 'Hold the organiser for new sales') as result
        `;
        return row.result;
      });
      const setOrgAgain = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.set_sales_hold(${ORG}::uuid, null::uuid, 'Hold the organiser for new sales') as result
        `;
        return row.result;
      });
      const setEvent = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.set_sales_hold(null::uuid, ${EVENT}::uuid, 'Hold this event for new sales') as result
        `;
        return row.result;
      });
      expect(setOrg.ok && setEvent.ok && setOrgAgain.ok).toBe(true);
      expect(setOrgAgain.changed).toBe(false);
      const [active] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.sales_holds where lifted_at is null
      `;
      expect(active.n).toBe(2);
      const [freezes] = await sql<{ n: number }[]>`select count(*)::int as n from public.payout_freezes`;
      expect(freezes.n).toBe(1);
      const held = await sql<{ sales_held: boolean }[]>`
        select private.sales_held(${ORG}::uuid, ${EVENT_B}::uuid) as sales_held
      `;
      expect(held[0].sales_held).toBe(true);
      const lift = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.lift_sales_hold(${ORG}::uuid, null::uuid, 'Lift the organiser hold') as result
        `;
        return row.result;
      });
      const liftAgain = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.lift_sales_hold(${ORG}::uuid, null::uuid, 'Lift the organiser hold') as result
        `;
        return row.result;
      });
      expect(lift.ok).toBe(true);
      expect(liftAgain.changed).toBe(false);
      const [freezesAfter] = await sql<{ n: number }[]>`select count(*)::int as n from public.payout_freezes`;
      expect(freezesAfter.n).toBe(1);
      const [audits] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action in ('sales_hold.set', 'sales_hold.lift')
      `;
      expect(audits.n).toBe(3);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("blocks new checkouts for a held event or organiser and leaves an existing ticket in place", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const [held] = await sql<{ create_hold: { ok?: boolean; order_id?: string; error?: string } }[]>`
        select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, 'hold-key-existing-01') as create_hold
      `;
      expect(held.create_hold.ok, JSON.stringify(held.create_hold)).toBe(true);
      const orderId = held.create_hold.order_id!;
      const [ticket] = await sql<{ id: string }[]>`
        insert into public.tickets (order_id, event_id, holder_name)
        values (${orderId}::uuid, ${EVENT}::uuid, 'Ama Mensah')
        returning id
      `;
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`
          select public.set_sales_hold(null::uuid, ${EVENT}::uuid, 'Stop new sales on this event')
        `;
      });
      const [blocked] = await sql<{ create_hold: { ok?: boolean; error?: string; order_id?: string } }[]>`
        select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, 'hold-key-blocked-0001') as create_hold
      `;
      expect(blocked.create_hold.ok).toBe(false);
      expect(blocked.create_hold.error).toBe("sales_held");
      expect(blocked.create_hold.order_id).toBeUndefined();
      const [other] = await sql<{ create_hold: { ok?: boolean; error?: string } }[]>`
        select public.create_hold(${EVENT_B}::uuid, ${TIER_B}::uuid, 1, 'hold-key-other-event1') as create_hold
      `;
      expect(other.create_hold.ok, JSON.stringify(other.create_hold)).toBe(true);
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.lift_sales_hold(null::uuid, ${EVENT}::uuid, 'Lift the event hold')`;
        await tx`select public.set_sales_hold(${ORG}::uuid, null::uuid, 'Stop new sales for this organiser')`;
      });
      const [orgBlocked] = await sql<{ create_hold: { ok?: boolean; error?: string } }[]>`
        select public.create_hold(${EVENT_B}::uuid, ${TIER_B}::uuid, 1, 'hold-key-org-blocked1') as create_hold
      `;
      expect(orgBlocked.create_hold.error).toBe("sales_held");
      const [free] = await sql<{ free_claim: { ok?: boolean; error?: string } }[]>`
        select public.free_claim(
          ${EVENT}::uuid, ${TIER_FREE}::uuid, 1, 'Ama Mensah', '+233240000001', 'free-claim-held-0001'
        ) as free_claim
      `;
      expect(free.free_claim.error).toBe("sales_held");
      const [pack] = await sql<{ start_pack_payment: { ok?: boolean; error?: string } }[]>`
        select private.start_pack_payment(${EVENT}::uuid, 50, 'pack-held-key-00001') as start_pack_payment
      `;
      expect(pack.start_pack_payment.error).toBe("sales_held");
      const [still] = await sql<{ id: string; status: string }[]>`
        select t.id, o.status
        from public.tickets t
        join public.orders o on o.id = t.order_id
        where t.id = ${ticket.id}::uuid
      `;
      expect(still.id).toBe(ticket.id);
      expect(still.status).not.toBe("refunded");
      expect(still.status).not.toBe("void");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("does not raise a cap while the organiser or that event is held, and a different event hold does not block", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.set_sales_hold(null::uuid, ${EVENT_B}::uuid, 'Hold the other event only')`;
      });
      const allowed = await asUser(sql, USER_A, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.submit_limit_request(${EVENT}::uuid, 800000, 'Needs a higher limit') as result
        `;
        return row.result;
      });
      expect(allowed.ok, JSON.stringify(allowed)).toBe(true);
      await sql`delete from public.limit_requests where organizer_id = ${ORG}::uuid`;
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.lift_sales_hold(null::uuid, ${EVENT_B}::uuid, 'Lift the other event')`;
        await tx`select public.set_sales_hold(null::uuid, ${EVENT}::uuid, 'Hold the event on the request')`;
      });
      const blocked = await asUser(sql, USER_A, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.submit_limit_request(${EVENT}::uuid, 800000, 'Needs a higher limit') as result
        `;
        return row.result;
      });
      expect(blocked.error).toBe("sales_held");
      const [none] = await sql<{ n: number }[]>`select count(*)::int as n from public.limit_requests`;
      expect(none.n).toBe(0);
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.lift_sales_hold(null::uuid, ${EVENT}::uuid, 'Lift so we can file the ask')`;
      });
      const filed = await asUser(sql, USER_A, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.submit_limit_request(${EVENT}::uuid, 800000, 'Needs a higher limit') as result
        `;
        return row.result;
      });
      expect(filed.ok).toBe(true);
      const filedId = filed.id ?? "";
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.set_sales_hold(${ORG}::uuid, null::uuid, 'Hold the organiser')`;
      });
      const decided = await asUser(sql, USER_ADMIN, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.decide_limit_request(${filedId}::uuid, true) as result
        `;
        return row.result;
      });
      expect(decided.error).toBe("sales_held");
      const [cap] = await sql<{ sales_cap_pesewas: number; status: string }[]>`
        select o.sales_cap_pesewas, r.status
        from public.organizers o
        join public.limit_requests r on r.organizer_id = o.id
        where o.id = ${ORG}::uuid
      `;
      expect(cap.sales_cap_pesewas).toBe(300000);
      expect(cap.status).toBe("pending");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("maps an open report and a sales hold into the automatic limit reasons, and still does nothing while the switch is off", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      await sql.unsafe(
        `update public.organizers set created_at = pg_catalog.now() - interval '20 days' where id = '${ORG}'`,
      );
      await sql`
        insert into public.organizer_verifications (organizer_id, ghana_card_verified_at, name_matches, checked_by)
        values (${ORG}::uuid, '2026-01-02 00:00:00+00'::timestamptz, true, 'Example checker')
      `;
      const past = "11111111-1111-4111-8111-111111111115";
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility)
        values (
          ${past}::uuid, ${ORG}::uuid, 'Past', 'past-night',
          'published'::public.event_status, 'public'
        )
      `;
      const [order] = await sql<{ id: string }[]>`
        insert into public.orders (
          organizer_id, event_id, status, buyer_phone, currency, face_value_pesewas, ticket_pesewas
        ) values (${ORG}::uuid, ${past}::uuid, 'paid', '+233240000002', 'GHS', 0, 0)
        returning id
      `;
      const [ticket] = await sql<{ id: string }[]>`
        insert into public.tickets (order_id) values (${order.id}::uuid) returning id
      `;
      await sql`
        insert into public.ticket_scans (ticket_id, admitted, counts_as_qr, method)
        values (${ticket.id}::uuid, true, false, 'manual')
      `;
      await sql`
        update public.events
        set ends_at = pg_catalog.now() - interval '2 days'
        where id = ${past}::uuid
      `;
      await sql`
        insert into public.limit_requests (id, organizer_id, event_id, asked_pesewas)
        values ('33333333-3333-4333-8333-333333333333'::uuid, ${ORG}::uuid, ${EVENT}::uuid, 800000)
      `;
      const [off] = await sql<{ result: { enabled?: boolean; approved?: string[] } }[]>`
        select public.auto_approve_limit_requests(5) as result
      `;
      expect(off.result.enabled).toBe(false);
      expect(off.result.approved ?? []).toEqual([]);
      await sql`update public.ticket_tiers set quantity = 1000 where event_id = ${EVENT}::uuid`;
      await sql`update public.payout_release_controls set limit_auto_approve_enabled = true where id = 1`;
      const other = "11111111-1111-4111-8111-111111111116";
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility)
        values (${other}::uuid, ${ORG}::uuid, 'Side', 'side-night', 'published'::public.event_status, 'public')
      `;
      const filed = await fileReport(sql, other, "scam", "Open on another event of this organiser", null);
      expect(filed.ok).toBe(true);
      const reportId = filed.id ?? "";
      const [pending] = await sql<{ result: { pending?: { id: string; reasons: string[] }[]; approved?: string[] } }[]>`
        select public.auto_approve_limit_requests(5) as result
      `;
      const reasons = pending.result.pending?.find((row) => row.id === "33333333-3333-4333-8333-333333333333")?.reasons ?? [];
      expect(reasons).toContain("open_report");
      expect(pending.result.approved ?? []).toEqual([]);
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.resolve_event_report(${reportId}::uuid, 'dismissed'::text, 'Not a scam'::text)`;
        await tx`select public.set_sales_hold(null::uuid, ${EVENT}::uuid, 'Hold the event on the request')`;
      });
      const [held] = await sql<{ result: { pending?: { id: string; reasons: string[] }[] } }[]>`
        select public.auto_approve_limit_requests(5) as result
      `;
      const heldReasons = held.result.pending?.find((row) => row.id === "33333333-3333-4333-8333-333333333333")?.reasons ?? [];
      expect(heldReasons).toContain("sales_held");
      expect(heldReasons).not.toContain("open_report");
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.lift_sales_hold(null::uuid, ${EVENT}::uuid, 'Lift the event hold')`;
      });
      const [owner] = await sql<{ id: string }[]>`select id from public.profiles where user_id = ${USER_OWNER}::uuid`;
      await sql`
        insert into public.payout_freezes (organizer_id, reason, frozen_by)
        values (${ORG}::uuid, 'payout only', ${owner.id}::uuid)
      `;
      const [approved] = await sql<{ result: { approved?: string[] } }[]>`
        select public.auto_approve_limit_requests(5) as result
      `;
      expect(approved.result.approved ?? []).toContain("33333333-3333-4333-8333-333333333333");
      const [cap] = await sql<{ sales_cap_pesewas: number }[]>`
        select sales_cap_pesewas from public.organizers where id = ${ORG}::uuid
      `;
      expect(cap.sales_cap_pesewas).toBe(800000);
      const [switchRow] = await sql<{ limit_auto_approve_enabled: boolean }[]>`
        select limit_auto_approve_enabled from public.payout_release_controls where id = 1
      `;
      await sql`update public.payout_release_controls set limit_auto_approve_enabled = false where id = 1`;
      expect(switchRow.limit_auto_approve_enabled).toBe(true);
      const [nowOff] = await sql<{ enabled: boolean }[]>`
        select limit_auto_approve_enabled as enabled from public.payout_release_controls where id = 1
      `;
      expect(nowOff.enabled).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("hides the new tables from anon and authenticated and keeps owner functions off anon", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const [priv] = await sql<{
        anon_reports: boolean;
        auth_reports: boolean;
        anon_holds: boolean;
        auth_holds: boolean;
        anon_resolve: boolean;
        anon_set: boolean;
        anon_helper: boolean;
        auth_helper: boolean;
        service_helper: boolean;
        anon_submit: boolean;
        auth_submit: boolean;
        service_submit: boolean;
      }[]>`
        select
          has_table_privilege('anon', 'public.reports', 'SELECT') as anon_reports,
          has_table_privilege('authenticated', 'public.reports', 'SELECT') as auth_reports,
          has_table_privilege('anon', 'public.sales_holds', 'SELECT') as anon_holds,
          has_table_privilege('authenticated', 'public.sales_holds', 'SELECT') as auth_holds,
          has_function_privilege('anon', 'public.resolve_event_report(uuid,text,text)', 'EXECUTE') as anon_resolve,
          has_function_privilege('anon', 'public.set_sales_hold(uuid,uuid,text)', 'EXECUTE') as anon_set,
          has_function_privilege('anon', 'private.sales_held(uuid,uuid)', 'EXECUTE') as anon_helper,
          has_function_privilege('authenticated', 'private.sales_held(uuid,uuid)', 'EXECUTE') as auth_helper,
          has_function_privilege('service_role', 'private.sales_held(uuid,uuid)', 'EXECUTE') as service_helper,
          has_function_privilege('anon', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE') as anon_submit,
          has_function_privilege('authenticated', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE') as auth_submit,
          has_function_privilege('service_role', 'public.submit_event_report(uuid,text,text,text)', 'EXECUTE') as service_submit
      `;
      expect(priv).toEqual({
        anon_reports: false,
        auth_reports: false,
        anon_holds: false,
        auth_holds: false,
        anon_resolve: false,
        anon_set: false,
        anon_helper: false,
        auth_helper: false,
        service_helper: false,
        anon_submit: false,
        auth_submit: false,
        service_submit: true,
      });
      for (const role of ["anon", "authenticated"] as const) {
        let denied = false;
        try {
          await sql.begin(async (tx) => {
            await tx.unsafe(`set local role ${role}`);
            await tx`
              select public.submit_event_report(${EVENT}::uuid, 'scam'::text, 'A direct call'::text, null::text)
            `;
          });
        } catch (error) {
          denied = /permission denied/i.test(String(error));
        }
        expect(denied, role).toBe(true);
      }
      const stranger = await asUser(sql, USER_A, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.resolve_event_report('99999999-9999-4999-8999-999999999999'::uuid, 'closed'::text, 'no'::text) as result
        `;
        return row.result;
      });
      expect(stranger.error).toBe("forbidden");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("stops a fourth report on the same event within an hour, and a twenty-first within a day", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      for (let i = 0; i < 3; i += 1) {
        const filed = await fileReport(sql, EVENT, "scam", `Report ${i} with enough detail`, null);
        expect(filed.ok, JSON.stringify(filed)).toBe(true);
      }
      const blocked = await fileReport(sql, EVENT, "pay_outside", "A fourth report in the same hour", null);
      expect(blocked).toEqual({ ok: false, error: "rate_limit" });
      const [hourCount] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.reports where event_id = ${EVENT}::uuid
      `;
      expect(hourCount.n).toBe(3);

      await sql`delete from public.reports where event_id = ${EVENT}::uuid`;
      await sql`
        insert into public.reports (event_id, organizer_id, report_type, details, status, created_at)
        select ${EVENT}::uuid, ${ORG}::uuid, 'didnt_happen', 'An older report', 'open',
          pg_catalog.now() - interval '2 hours'
        from pg_catalog.generate_series(1, 20)
      `;
      const day = await fileReport(sql, EVENT, "didnt_happen", "One more after twenty in a day", null);
      expect(day).toEqual({ ok: false, error: "rate_limit" });
      const [dayCount] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.reports where event_id = ${EVENT}::uuid
      `;
      expect(dayCount.n).toBe(20);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("refuses a contact longer than 200 characters as contact_too_long", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const filed = await fileReport(sql, EVENT, "scam", "They asked for money outside the app", "c".repeat(201));
      expect(filed).toEqual({ ok: false, error: "contact_too_long" });
      const [count] = await sql<{ n: number }[]>`select count(*)::int as n from public.reports`;
      expect(count.n).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("requires a resolver when a report is closed or dismissed", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const filed = await fileReport(sql, EVENT, "scam", "They asked for money outside the app", null);
      expect(filed.ok).toBe(true);
      const reportId = filed.id ?? "";
      await expect(
        sql`
          update public.reports
          set status = 'closed', resolved_at = pg_catalog.now(), resolved_reason = 'Closed without a person'
          where id = ${reportId}::uuid
        `,
      ).rejects.toThrow(/reports_resolved_chk/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("declines a held organiser's limit request without changing the cap", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const filed = await asUser(sql, USER_A, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.submit_limit_request(${EVENT}::uuid, 800000, 'Needs a higher limit') as result
        `;
        return row.result;
      });
      expect(filed.ok, JSON.stringify(filed)).toBe(true);
      const filedId = filed.id ?? "";
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.set_sales_hold(${ORG}::uuid, null::uuid, 'Hold the organiser')`;
      });
      const decided = await asUser(sql, USER_ADMIN, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.decide_limit_request(${filedId}::uuid, false) as result
        `;
        return row.result;
      });
      expect(decided).toMatchObject({ ok: true });
      const [cap] = await sql<{ sales_cap_pesewas: number; status: string }[]>`
        select o.sales_cap_pesewas, r.status
        from public.organizers o
        join public.limit_requests r on r.id = ${filedId}::uuid
        where o.id = ${ORG}::uuid
      `;
      expect(cap).toEqual({ sales_cap_pesewas: 300000, status: "declined" });
      const [audits] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.audit_log where action = 'limit_request.decide'
      `;
      expect(audits.n).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("replays a checkout hold after a sales hold is set and does not open a second order", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const [first] = await sql<{ create_hold: { ok?: boolean; order_id?: string; error?: string } }[]>`
        select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, 'hold-key-replay-0001') as create_hold
      `;
      expect(first.create_hold.ok, JSON.stringify(first.create_hold)).toBe(true);
      const orderId = first.create_hold.order_id ?? "";
      expect(orderId).not.toBe("");
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.set_sales_hold(null::uuid, ${EVENT}::uuid, 'Hold this event after the hold exists')`;
      });
      const [replay] = await sql<{ create_hold: { ok?: boolean; order_id?: string; error?: string } }[]>`
        select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, 'hold-key-replay-0001') as create_hold
      `;
      expect(replay.create_hold.error).toBeUndefined();
      expect(replay.create_hold.ok).toBe(true);
      expect(replay.create_hold.order_id).toBe(orderId);
      const [orders] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.orders where event_id = ${EVENT}::uuid
      `;
      expect(orders.n).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("checks the organiser role before a pack sales hold", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.set_sales_hold(null::uuid, ${EVENT}::uuid, 'Hold this event')`;
      });
      await expect(
        asUser(sql, USER_ADMIN, "aal2", async (tx) => {
          await tx.unsafe(`select set_config('request.jwt.claim.role', 'authenticated', true)`);
          await tx`
            select private.start_pack_payment(${EVENT}::uuid, 50, 'pack-role-before-hold') as start_pack_payment
          `;
        }),
      ).rejects.toThrow(/forbidden/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("does not teach payout release to read the new open reports", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const [body] = await sql<{ src: string }[]>`
        select p.prosrc as src
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'release_event_payout'
      `;
      expect(body.src).not.toContain("sales_holds");
      expect(body.src).not.toContain("public.reports");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("accepts the report page reasons and stores a contact message behind RLS", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      for (const type of ["unsafe", "copied", "other"]) {
        const filed = await fileReport(sql, EVENT_B, type, `Details for ${type}`, "ama.mensah@gmail.com");
        expect(filed.ok, JSON.stringify(filed)).toBe(true);
      }
      const rejected = await fileReport(sql, EVENT_B, "not_a_reason", "Nope", null);
      expect(rejected.ok).toBe(false);
      expect(rejected.error).toBe("bad_type");
      const [message] = await sql<{ result: Json }[]>`
        select public.submit_contact_message('ama.mensah@gmail.com', 'My ticket', 'How can we help?') as result
      `;
      expect(message.result.ok).toBe(true);
      const [guard] = await sql<{ anon_read: boolean; anon_exec: boolean; auth_exec: boolean; service_exec: boolean }[]>`
        select
          has_table_privilege('anon', 'public.contact_messages', 'SELECT') as anon_read,
          has_function_privilege('anon', 'public.submit_contact_message(text,text,text)', 'EXECUTE') as anon_exec,
          has_function_privilege('authenticated', 'public.submit_contact_message(text,text,text)', 'EXECUTE') as auth_exec,
          has_function_privilege('service_role', 'public.submit_contact_message(text,text,text)', 'EXECUTE') as service_exec
      `;
      expect(guard.anon_read).toBe(false);
      expect(guard.anon_exec).toBe(false);
      expect(guard.auth_exec).toBe(false);
      expect(guard.service_exec).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);
});
