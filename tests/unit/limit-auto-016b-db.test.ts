import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/postgres";
const ORG = "44444444-4444-4444-4444-444444444444";
const EVENT = "11111111-1111-4111-8111-111111111111";
const TIER = "22222222-2222-4222-8222-222222222222";
const REQ = "33333333-3333-4333-8333-333333333333";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const USER_ADMIN = "cccccccc-cccc-cccc-cccc-ccccccccccc3";
const USER_OWNER = "dddddddd-dddd-dddd-dddd-ddddddddddd4";
const PHONE = "+233240000099";

type AutoResult = {
  ok?: boolean;
  enabled?: boolean;
  error?: string;
  approved?: string[];
  pending?: { id: string; reasons: string[] }[];
};

type SwitchResult = { ok?: boolean; error?: string; enabled?: boolean };

function localUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.replace(/^postgresql:/, "postgres:"));
    if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) return null;
    return raw;
  } catch {
    return null;
  }
}

function pgError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isAssertion(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && ("matcherResult" in error || (error instanceof Error && error.name === "AssertionError")));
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
  const profiles = await sql<{ id: string; user_id: string }[]>`
    select id, user_id from public.profiles
    where user_id in (${USER_A}::uuid, ${USER_ADMIN}::uuid, ${USER_OWNER}::uuid)
  `;
  const profile = (userId: string) => profiles.find((row) => row.user_id === userId)!.id;
  await sql`update public.profiles set is_platform_owner = true where user_id = ${USER_OWNER}::uuid`;
  await sql`
    insert into public.admin_allowlist (profile_id) values
      (${profile(USER_ADMIN)}::uuid),
      (${profile(USER_OWNER)}::uuid)
  `;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready)
    values (${ORG}::uuid, ${profile(USER_A)}::uuid, 'limit-a', 'Limit A', 300000, false)
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    values (${ORG}::uuid, ${profile(USER_A)}::uuid, 'owner')
  `;
  return { profile };
}

async function addAskEvent(sql: postgres.Sql, asked = 800000) {
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility)
    values (
      ${EVENT}::uuid, ${ORG}::uuid, 'Ask night', 'ask-night',
      'published'::public.event_status, 'public'
    )
  `;
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values (${TIER}::uuid, ${EVENT}::uuid, 'General', 1000, 1000)
  `;
  await sql`
    insert into public.limit_requests (id, organizer_id, event_id, asked_pesewas)
    values (${REQ}::uuid, ${ORG}::uuid, ${EVENT}::uuid, ${asked})
  `;
}

async function enableRule(sql: postgres.Sql) {
  await sql`
    update public.payout_release_controls
    set limit_auto_approve_enabled = true
    where id = 1
  `;
}

async function matchNames(sql: postgres.Sql) {
  await sql`
    insert into public.organizer_verifications (
      organizer_id, ghana_card_verified_at, name_matches, checked_by
    )
    values (${ORG}::uuid, '2026-01-02 00:00:00+00'::timestamptz, true, 'Example checker')
  `;
}

async function ageDays(sql: postgres.Sql, days: string) {
  await sql.unsafe(
    `update public.organizers set created_at = pg_catalog.now() - interval '${days}' where id = '${ORG}'`,
  );
}

async function freePast(sql: postgres.Sql, kind: "admitted" | "cancelled" | "future" | "noscan") {
  const id = crypto.randomUUID();
  const slug = `past-${id.slice(0, 8)}`;
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility)
    values (${id}::uuid, ${ORG}::uuid, 'Past', ${slug}, 'published'::public.event_status, 'public')
  `;
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values (${crypto.randomUUID()}::uuid, ${id}::uuid, 'Free', 0, 10)
  `;
  if (kind !== "noscan") {
    const [order] = await sql<{ id: string }[]>`
      insert into public.orders (
        organizer_id, event_id, status, buyer_phone, currency, face_value_pesewas, ticket_pesewas
      ) values (${ORG}::uuid, ${id}::uuid, 'paid', ${PHONE}, 'GHS', 0, 0)
      returning id
    `;
    const [ticket] = await sql<{ id: string }[]>`
      insert into public.tickets (order_id) values (${order.id}::uuid) returning id
    `;
    await sql`
      insert into public.ticket_scans (ticket_id, admitted, counts_as_qr, method)
      values (${ticket.id}::uuid, true, false, 'manual')
    `;
  }
  if (kind === "future") {
    await sql`update public.events set ends_at = '2027-06-01 00:00:00+00'::timestamptz where id = ${id}::uuid`;
    return;
  }
  const status = kind === "cancelled" ? "cancelled" : "ended";
  await sql`
    update public.events
    set status = ${status}::public.event_status, ends_at = '2026-01-01 00:00:00+00'::timestamptz
    where id = ${id}::uuid
  `;
}

async function keepPending(sql: postgres.Sql) {
  await sql`
    insert into public.reports (event_id, organizer_id, report_type, details, status)
    values (${EVENT}::uuid, ${ORG}::uuid, 'scam', 'Keeps this ask pending', 'open')
  `;
}

async function ready(sql: postgres.Sql, asked = 800000) {
  await resetAndMigrate(sql);
  await seed(sql);
  await addAskEvent(sql, asked);
  await ageDays(sql, "20 days");
  await matchNames(sql);
  await freePast(sql, "admitted");
  await enableRule(sql);
}

async function callAuto(sql: postgres.Sql, limit = 5): Promise<AutoResult> {
  const [row] = await sql<{ result: AutoResult }[]>`
    select public.auto_approve_limit_requests(${limit}) as result
  `;
  return row.result;
}

function reasons(result: AutoResult, id = REQ): string[] {
  return [...(result.pending?.find((row) => row.id === id)?.reasons ?? [])].sort();
}

async function capOf(sql: postgres.Sql) {
  const [org] = await sql<{ sales_cap_pesewas: number }[]>`
    select sales_cap_pesewas from public.organizers where id = ${ORG}::uuid
  `;
  const [event] = await sql<{ sales_cap_pesewas: number | null }[]>`
    select sales_cap_pesewas from public.events where id = ${EVENT}::uuid
  `;
  const [req] = await sql<{ status: string; decision_source: string | null; decided_by: string | null }[]>`
    select status, decision_source, decided_by from public.limit_requests where id = ${REQ}::uuid
  `;
  return { org: org.sales_cap_pesewas, event: event.sales_cap_pesewas, ...req };
}

async function auditCount(sql: postgres.Sql, action: string) {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.audit_log where action = ${action}
  `;
  return row.n;
}

async function stubClear(sql: postgres.Sql) {
  await sql.unsafe(`
    create or replace function private.limit_auto_data_reasons(p_organizer_id uuid, p_event_id uuid, p_asked int)
    returns text[]
    language sql
    stable
    security definer
    set search_path = ''
    as $fn$
      select '{}'::text[];
    $fn$;
  `);
}

async function asUser<T>(
  sql: postgres.Sql,
  userId: string,
  aal: string,
  fn: (tx: postgres.TransactionSql) => Promise<T>,
): Promise<T> {
  const result = await sql.begin(async (tx) => {
    await tx.unsafe(`select set_config('request.jwt.claim.sub', '${userId}', true)`);
    await tx.unsafe(`select set_config('request.jwt.claims', '{"aal":"${aal}","sub":"${userId}"}', true)`);
    await tx.unsafe(`set local role authenticated`);
    return fn(tx);
  });
  return result as T;
}

async function run(databaseUrl: string, fn: (sql: postgres.Sql) => Promise<void>): Promise<string | undefined> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    await fn(sql);
    return undefined;
  } catch (error) {
    if (isAssertion(error)) throw error;
    return pgError(error);
  } finally {
    await sql.end({ timeout: 2 });
  }
}

const databaseUrl = localUrl(url);
const readyDb = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !readyDb) {
    describe("016b limit auto approval", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(readyDb, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!readyDb)("016b limit auto approval", fn);
}

suite(() => {
  it("leaves a passing request pending when the rule is off, missing, or false", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await resetAndMigrate(sql);
      await seed(sql);
      await addAskEvent(sql);
      await ageDays(sql, "20 days");
      await matchNames(sql);
      await freePast(sql, "admitted");
      await stubClear(sql);
      const off = await callAuto(sql);
      expect(off).toMatchObject({ ok: true, enabled: false, approved: [], pending: [] });
      expect((await capOf(sql)).status).toBe("pending");
      expect((await capOf(sql)).org).toBe(300000);
      expect(await auditCount(sql, "limit_request.auto_approve")).toBe(0);
      const [mail] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'limit_decision'
      `;
      expect(mail.n).toBe(0);
      await enableRule(sql);
      await sql`update public.payout_release_controls set limit_auto_approve_enabled = false where id = 1`;
      const explicit = await callAuto(sql);
      expect(explicit.enabled).toBe(false);
      expect((await capOf(sql)).status).toBe("pending");
      await sql`delete from public.payout_release_controls where id = 1`;
      const missing = await callAuto(sql);
      expect(missing).toMatchObject({ ok: true, enabled: false, approved: [] });
      const [left] = await sql<{ n: number }[]>`select count(*)::int as n from public.payout_release_controls`;
      expect(left.n).toBe(0);
      expect((await capOf(sql)).org).toBe(300000);
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("stays pending when names, reports, or freeze cannot be shown, and does not use payout freezes", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql);
      await sql`delete from public.organizer_verifications where organizer_id = ${ORG}::uuid`;
      const blocked = await callAuto(sql);
      expect(blocked.enabled).toBe(true);
      expect(blocked.approved).toEqual([]);
      expect(reasons(blocked)).toContain("names_unverified");
      expect(reasons(blocked)).not.toContain("reports_unavailable");
      expect(reasons(blocked)).not.toContain("freeze_unavailable");
      expect((await capOf(sql)).status).toBe("pending");
      expect((await capOf(sql)).org).toBe(300000);
      expect(await auditCount(sql, "limit_request.auto_approve")).toBe(0);
      const [mail] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages
        where template_id = 'limit_decision' or channel = 'whatsapp'
      `;
      expect(mail.n).toBe(0);
      const [graduated] = await sql<{ ok: boolean }[]>`
        select private.organiser_graduated(${ORG}::uuid) as ok
      `;
      expect(graduated.ok).toBe(false);

      await sql`delete from public.organizer_verifications where organizer_id = ${ORG}::uuid`;
      expect(reasons(await callAuto(sql))).toContain("names_unverified");
      await sql`
        insert into public.organizer_verifications (organizer_id, ghana_card_verified_at, name_matches)
        values (${ORG}::uuid, null, true)
      `;
      expect(reasons(await callAuto(sql))).toContain("names_unverified");
      await sql`
        update public.organizer_verifications
        set ghana_card_verified_at = '2026-01-02 00:00:00+00'::timestamptz, name_matches = false
        where organizer_id = ${ORG}::uuid
      `;
      expect(reasons(await callAuto(sql))).toContain("names_unverified");
      await sql`
        update public.organizer_verifications
        set name_matches = true, checked_by = 'Example checker'
        where organizer_id = ${ORG}::uuid
      `;
      await keepPending(sql);
      expect(reasons(await callAuto(sql))).not.toContain("names_unverified");
      expect(reasons(await callAuto(sql))).toContain("open_report");
      const [owner] = await sql<{ id: string }[]>`
        select id from public.profiles where user_id = ${USER_OWNER}::uuid
      `;
      await sql`
        insert into public.payout_freezes (organizer_id, reason, frozen_by)
        values (${ORG}::uuid, 'payout hold', ${owner.id}::uuid)
      `;
      const [freezes] = await sql<{ n: number }[]>`select count(*)::int as n from public.payout_freezes`;
      const withFreeze = reasons(await callAuto(sql));
      expect(withFreeze).toContain("open_report");
      expect(withFreeze).not.toContain("sales_held");
      expect(withFreeze.join(" ")).not.toContain("payout");
      const [freezesAfter] = await sql<{ n: number }[]>`select count(*)::int as n from public.payout_freezes`;
      expect(freezesAfter.n).toBe(freezes.n);
      const [body] = await sql<{ src: string }[]>`
        select p.prosrc as src
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'private' and p.proname = 'auto_approve_limit_requests'
      `;
      expect(body.src).not.toContain("payout_freezes");
      expect(body.src).not.toContain("declined");
      expect((await capOf(sql)).status).toBe("pending");
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("fails closed on its own for debt, age, capacity, and a missing past check-in", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql);
      await keepPending(sql);
      await sql`insert into public.organizer_debts (organizer_id) values (${ORG}::uuid)`;
      expect(reasons(await callAuto(sql))).toContain("organizer_debt");
      expect((await capOf(sql)).status).toBe("pending");
      await sql`delete from public.organizer_debts where organizer_id = ${ORG}::uuid`;

      await sql`
        update public.profiles
        set created_at = pg_catalog.now() - interval '40 days'
        where user_id = ${USER_A}::uuid
      `;
      await ageDays(sql, "1 day");
      expect(reasons(await callAuto(sql))).toContain("account_too_new");
      await ageDays(sql, "14 days");
      await sql.unsafe(
        `update public.organizers set created_at = pg_catalog.now() - interval '14 days' + interval '1 minute' where id = '${ORG}'`,
      );
      expect(reasons(await callAuto(sql))).toContain("account_too_new");
      await ageDays(sql, "14 days");
      expect(reasons(await callAuto(sql))).not.toContain("account_too_new");

      await sql`update public.organizers set sales_cap_pesewas = 1000 where id = ${ORG}::uuid`;
      await sql`delete from public.ticket_tiers where event_id = ${EVENT}::uuid`;
      expect(reasons(await callAuto(sql))).toContain("tier_data_missing");
      expect(reasons(await callAuto(sql))).not.toContain("above_capacity");
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity) values
          (${TIER}::uuid, ${EVENT}::uuid, 'Low', 1000, 10),
          ('55555555-5555-4555-8555-555555555555'::uuid, ${EVENT}::uuid, 'High', 3000, 30)
      `;
      await sql`update public.limit_requests set asked_pesewas = 80000 where id = ${REQ}::uuid`;
      expect(reasons(await callAuto(sql))).not.toContain("above_capacity");
      await sql`update public.limit_requests set asked_pesewas = 80001 where id = ${REQ}::uuid`;
      expect(reasons(await callAuto(sql))).toContain("above_capacity");
      await sql`update public.limit_requests set asked_pesewas = 800000 where id = ${REQ}::uuid`;

      await sql`update public.events set status = 'cancelled'::public.event_status where organizer_id = ${ORG}::uuid and id <> ${EVENT}::uuid`;
      expect(reasons(await callAuto(sql))).toContain("no_past_event");
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("does not treat a cancelled, future, or scan-free event as the past check-in", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await resetAndMigrate(sql);
      await seed(sql);
      await addAskEvent(sql);
      await ageDays(sql, "20 days");
      await matchNames(sql);
      await enableRule(sql);
      await keepPending(sql);
      expect(reasons(await callAuto(sql))).toContain("no_past_event");
      await freePast(sql, "future");
      expect(reasons(await callAuto(sql))).toContain("no_past_event");
      await freePast(sql, "noscan");
      expect(reasons(await callAuto(sql))).toContain("no_past_event");
      await freePast(sql, "cancelled");
      expect(reasons(await callAuto(sql))).toContain("no_past_event");
      await freePast(sql, "admitted");
      expect(reasons(await callAuto(sql))).not.toContain("no_past_event");
      const [graduated] = await sql<{ ok: boolean }[]>`
        select private.organiser_graduated(${ORG}::uuid) as ok
      `;
      expect(graduated.ok).toBe(false);
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("leaves an ask above GH¢10,000 pending for the owner, and never writes declined", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql, 1000001);
      const result = await callAuto(sql);
      expect(result.approved ?? []).toEqual([]);
      expect((await capOf(sql)).status).toBe("pending");
      expect((await capOf(sql)).org).toBe(300000);
      const [declined] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.limit_requests where status = 'declined'
      `;
      expect(declined.n).toBe(0);
      const hand = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
          select public.decide_limit_request(${REQ}::uuid, true) as result
        `;
        return row.result;
      });
      expect(hand).toMatchObject({ ok: true });
      expect((await capOf(sql)).status).toBe("approved");
      expect((await capOf(sql)).org).toBe(1000001);
      expect((await capOf(sql)).decision_source).toBe("admin");
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("leaves not_a_raise pending and does not approve a request only because it waited", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql, 300000);
      await keepPending(sql);
      expect(reasons(await callAuto(sql))).toContain("not_a_raise");
      expect((await capOf(sql)).status).toBe("pending");
      expect((await capOf(sql)).org).toBe(300000);
      await sql`
        update public.limit_requests
        set asked_pesewas = 800000, created_at = pg_catalog.now() - interval '400 days'
        where id = ${REQ}::uuid
      `;
      const waited = await callAuto(sql);
      expect(waited.approved).toEqual([]);
      expect((await capOf(sql)).status).toBe("pending");
      await stubClear(sql);
      const later = await callAuto(sql);
      expect(later.approved).toContain(REQ);
      expect((await capOf(sql)).status).toBe("approved");
      expect((await capOf(sql)).org).toBe(800000);
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("leaves the row pending when checked_by is null or blank", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql);
      await sql`
        update public.organizer_verifications
        set checked_by = null
        where organizer_id = ${ORG}::uuid
      `;
      expect(reasons(await callAuto(sql))).toContain("names_unverified");
      expect((await capOf(sql)).status).toBe("pending");
      await sql`
        update public.organizer_verifications
        set checked_by = ''
        where organizer_id = ${ORG}::uuid
      `;
      expect(reasons(await callAuto(sql))).toContain("names_unverified");
      expect((await capOf(sql)).status).toBe("pending");
      await sql`
        update public.organizer_verifications
        set checked_by = '   '
        where organizer_id = ${ORG}::uuid
      `;
      expect(reasons(await callAuto(sql))).toContain("names_unverified");
      expect((await capOf(sql)).status).toBe("pending");
      const [declined] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.limit_requests where status = 'declined'
      `;
      expect(declined.n).toBe(0);
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("blocks a system raise one second inside 30 days and allows the boundary or older", async () => {
    // D-194: "in the last 30 times 24 hours" is decided_at > now() - 30 days.
    // 30 days ago minus 1 second is inside that open interval and blocks.
    // A raise at exactly 30×24 hours, or older, does not block.
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql);
      await keepPending(sql);
      const prev = "18181818-1818-4818-8818-181818181818";
      await sql.begin(async (tx) => {
        await tx`
          insert into public.limit_requests (
            id, organizer_id, event_id, asked_pesewas, status, decision_source, decided_at
          ) values (
            ${prev}::uuid, ${ORG}::uuid, ${EVENT}::uuid, 400000, 'approved', 'system',
            pg_catalog.now() - interval '30 days' + interval '1 second'
          )
        `;
        const [inside] = await tx<{ result: AutoResult }[]>`
          select public.auto_approve_limit_requests(5) as result
        `;
        expect(reasons(inside.result)).toContain("auto_within_30_days");
        const [pendingInside] = await tx<{ status: string }[]>`
          select status from public.limit_requests where id = ${REQ}::uuid
        `;
        expect(pendingInside.status).toBe("pending");

        await tx`
          update public.limit_requests
          set decided_at = pg_catalog.now() - interval '30 days'
          where id = ${prev}::uuid
        `;
        const [boundary] = await tx<{ result: AutoResult }[]>`
          select public.auto_approve_limit_requests(5) as result
        `;
        expect(reasons(boundary.result)).not.toContain("auto_within_30_days");
        const [pendingBoundary] = await tx<{ status: string }[]>`
          select status from public.limit_requests where id = ${REQ}::uuid
        `;
        expect(pendingBoundary.status).toBe("pending");

        await tx`
          update public.limit_requests
          set decided_at = pg_catalog.now() - interval '30 days' - interval '1 second'
          where id = ${prev}::uuid
        `;
        const [older] = await tx<{ result: AutoResult }[]>`
          select public.auto_approve_limit_requests(5) as result
        `;
        expect(reasons(older.result)).not.toContain("auto_within_30_days");
        const [pendingOlder] = await tx<{ status: string }[]>`
          select status from public.limit_requests where id = ${REQ}::uuid
        `;
        expect(pendingOlder.status).toBe("pending");
      });
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("counts only automatic approvals in the last 30 days, and a hand decision still works", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql);
      await keepPending(sql);
      await sql`
        insert into public.limit_requests (
          id, organizer_id, event_id, asked_pesewas, status, decision_source, decided_at
        ) values (
          '12121212-1212-4212-8212-121212121212'::uuid,
          ${ORG}::uuid, ${EVENT}::uuid, 400000, 'approved', 'admin', pg_catalog.now()
        )
      `;
      expect(reasons(await callAuto(sql))).not.toContain("auto_within_30_days");
      await sql`
        insert into public.limit_requests (
          id, organizer_id, event_id, asked_pesewas, status, decision_source, decided_at
        ) values (
          '13131313-1313-4313-8313-131313131313'::uuid,
          ${ORG}::uuid, ${EVENT}::uuid, 500000, 'approved', 'system',
          pg_catalog.now() - interval '30 days' - interval '1 hour'
        )
      `;
      expect(reasons(await callAuto(sql))).not.toContain("auto_within_30_days");
      await sql`
        insert into public.limit_requests (
          id, organizer_id, event_id, asked_pesewas, status, decision_source, decided_at
        ) values (
          '14141414-1414-4414-8414-141414141414'::uuid,
          ${ORG}::uuid, ${EVENT}::uuid, 600000, 'approved', 'system',
          pg_catalog.now() - interval '29 days'
        )
      `;
      expect(reasons(await callAuto(sql))).toContain("auto_within_30_days");
      expect((await capOf(sql)).status).toBe("pending");
      await stubClear(sql);
      expect((await callAuto(sql)).approved).toEqual([]);
      await sql`
        update public.limit_requests
        set decided_at = pg_catalog.now() - interval '31 days'
        where id = '14141414-1414-4414-8414-141414141414'::uuid
      `;
      expect((await callAuto(sql)).approved).toContain(REQ);
      await sql`
        insert into public.limit_requests (id, organizer_id, event_id, asked_pesewas)
        values ('17171717-1717-4717-8717-171717171717'::uuid, ${ORG}::uuid, ${EVENT}::uuid, 900000)
      `;
      const again = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: { ok?: boolean; error?: string } }[]>`
          select public.decide_limit_request('17171717-1717-4717-8717-171717171717'::uuid, true) as result
        `;
        return row.result;
      });
      expect(again).toMatchObject({ ok: true });
      const [hand] = await sql<{ status: string; decision_source: string; sales_cap_pesewas: number }[]>`
        select r.status, r.decision_source, o.sales_cap_pesewas
        from public.limit_requests r
        join public.organizers o on o.id = r.organizer_id
        where r.id = '17171717-1717-4717-8717-171717171717'::uuid
      `;
      expect(hand).toMatchObject({ status: "approved", decision_source: "admin", sales_cap_pesewas: 900000 });
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("writes the organiser total or only that event, once, and queues limit_decision with a System audit", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql);
      await stubClear(sql);
      const first = await callAuto(sql);
      expect(first.approved).toEqual([REQ]);
      const after = await capOf(sql);
      expect(after).toMatchObject({ status: "approved", org: 800000, event: null, decision_source: "system", decided_by: null });
      const [mail] = await sql<{ n: number; subject: string; text: string }[]>`
        select count(*)::int as n,
          min(payload->>'subject') as subject,
          min(payload->>'text') as text
        from public.outbox_messages
        where channel = 'email' and template_id = 'limit_decision'
      `;
      expect(mail).toMatchObject({
        n: 1,
        subject: "Your sales limit was raised",
        text: "Your request to raise the sales limit was approved. The new limit is on your organiser dashboard.",
      });
      const [whatsapp] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where channel = 'whatsapp'
      `;
      expect(whatsapp.n).toBe(0);
      const [audit] = await sql<{ actor_id: string | null; actor_type: string; metadata: { actor?: string; checks?: string[] } }[]>`
        select actor_id, actor_type, metadata
        from public.audit_log
        where action = 'limit_request.auto_approve'
      `;
      expect(audit.actor_id).toBeNull();
      expect(audit.actor_type).toBe("system");
      expect(audit.metadata.actor).toBe("System");
      expect(audit.metadata.checks).toEqual([
        "names_match",
        "reports_unavailable",
        "freeze_unavailable",
        "no_debt",
        "account_age",
        "within_capacity",
        "past_event",
      ]);
      const second = await callAuto(sql);
      expect(second.approved).toEqual([]);
      expect(await auditCount(sql, "limit_request.auto_approve")).toBe(1);
      expect((await capOf(sql)).org).toBe(800000);

      await resetAndMigrate(sql);
      const seeded = await seed(sql);
      const past = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
      const clean = "16161616-1616-4616-8616-161616161616";
      const cleanTier = crypto.randomUUID();
      await sql`
        insert into public.events (id, organizer_id, title, slug, status, visibility)
        values (${clean}::uuid, ${ORG}::uuid, 'Clean', 'clean-night', 'published'::public.event_status, 'public')
      `;
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
        values (${cleanTier}::uuid, ${clean}::uuid, 'Paid', 50000, 5)
      `;
      const [order] = await sql<{ id: string }[]>`
        insert into public.orders (
          organizer_id, event_id, status, buyer_phone, currency, face_value_pesewas, ticket_pesewas
        ) values (${ORG}::uuid, ${clean}::uuid, 'paid', ${PHONE}, 'GHS', 50000, 50000)
        returning id
      `;
      for (let index = 0; index < 20; index += 1) {
        const [ticket] = await sql<{ id: string }[]>`
          insert into public.tickets (order_id) values (${order.id}::uuid) returning id
        `;
        await sql`
          insert into public.ticket_scans (ticket_id, admitted, counts_as_qr, method)
          values (${ticket.id}::uuid, true, true, 'qr')
        `;
      }
      await sql`
        update public.events
        set status = 'ended'::public.event_status, ends_at = ${past}::timestamptz
        where id = ${clean}::uuid
      `;
      await addAskEvent(sql, 800000);
      await sql`update public.events set sales_cap_pesewas = 400000 where id = ${EVENT}::uuid`;
      await enableRule(sql);
      await stubClear(sql);
      const [graduated] = await sql<{ ok: boolean }[]>`
        select private.organiser_graduated(${ORG}::uuid) as ok
      `;
      expect(graduated.ok).toBe(true);
      expect((await callAuto(sql)).approved).toEqual([REQ]);
      const raised = await capOf(sql);
      expect(raised.org).toBe(300000);
      expect(raised.event).toBe(800000);
      expect(seeded.profile(USER_A).length).toBeGreaterThan(0);
    });
    expect(error).toBeUndefined();
  }, 180_000);

  it("approves a locked pending row once when a second call skips it or an admin decides", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await ready(sql);
      await stubClear(sql);
      const left = postgres(databaseUrl!, { max: 1 });
      const right = postgres(databaseUrl!, { max: 1 });
      try {
        await left`begin`;
        await left`select id from public.limit_requests where id = ${REQ}::uuid for update`;
        await right`set lock_timeout = '2s'`;
        const skipped = await right<{ result: AutoResult }[]>`
          select public.auto_approve_limit_requests(5) as result
        `;
        expect(skipped[0]?.result.approved ?? []).toEqual([]);
        const held = await left<{ result: AutoResult }[]>`
          select public.auto_approve_limit_requests(5) as result
        `;
        expect(held[0]?.result.approved).toEqual([REQ]);
        await left`commit`;
      } finally {
        await left.end({ timeout: 1 }).catch(() => undefined);
        await right.end({ timeout: 1 }).catch(() => undefined);
      }
      expect(await auditCount(sql, "limit_request.auto_approve")).toBe(1);
      expect((await capOf(sql)).org).toBe(800000);

      await sql`
        update public.limit_requests
        set status = 'pending', decision_source = 'admin', decided_at = null, decided_by = null
        where id = ${REQ}::uuid
      `;
      await sql`update public.organizers set sales_cap_pesewas = 300000 where id = ${ORG}::uuid`;
      await sql`delete from public.audit_log where action = 'limit_request.auto_approve'`;
      await sql`delete from public.outbox_messages where template_id = 'limit_decision'`;
      const owner = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: { ok?: boolean } }[]>`
          select public.decide_limit_request(${REQ}::uuid, true) as result
        `;
        return row.result;
      });
      expect(owner.ok).toBe(true);
      const afterHand = await callAuto(sql);
      expect(afterHand.approved ?? []).toEqual([]);
      expect((await capOf(sql)).org).toBe(800000);
      expect(await auditCount(sql, "limit_request.auto_approve")).toBe(0);
      expect(await auditCount(sql, "limit_request.decide")).toBe(1);
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("examines at most five oldest pending asks", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await resetAndMigrate(sql);
      const seeded = await seed(sql);
      await enableRule(sql);
      const ids: string[] = [];
      for (let index = 1; index <= 6; index += 1) {
        const org = `66666666-6666-4666-8666-66666666666${index}`;
        const event = `77777777-7777-4777-8777-77777777777${index}`;
        const req = `88888888-8888-4888-8888-88888888888${index}`;
        ids.push(req);
        await sql`
          insert into public.organizers (id, owner_profile_id, slug, display_name)
          values (${org}::uuid, ${seeded.profile(USER_A)}::uuid, ${`batch-${index}`}, ${`Batch ${index}`})
        `;
        await sql`
          insert into public.events (id, organizer_id, title, slug, status, visibility)
          values (${event}::uuid, ${org}::uuid, 'Batch', ${`batch-event-${index}`}, 'published'::public.event_status, 'public')
        `;
        await sql`
          insert into public.limit_requests (id, organizer_id, event_id, asked_pesewas, created_at)
          values (
            ${req}::uuid, ${org}::uuid, ${event}::uuid, 800000,
            ${`2026-01-0${index} 00:00:00+00`}::timestamptz
          )
        `;
      }
      const result = await callAuto(sql, 100);
      const seen = (result.pending ?? []).map((row) => row.id);
      expect(seen).toEqual(ids.slice(0, 5));
      const [newest] = await sql<{ status: string }[]>`
        select status from public.limit_requests where id = ${ids[5]}::uuid
      `;
      expect(newest.status).toBe("pending");
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("lets only an owner with aal2 and a reason flip the switch", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await resetAndMigrate(sql);
      const seeded = await seed(sql);
      const blank = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.set_limit_auto_approve_enabled(true, '   ') as result
        `;
        return row.result;
      });
      expect(blank).toMatchObject({ ok: false, error: "reason_required" });
      const [flag0] = await sql<{ enabled: boolean }[]>`
        select limit_auto_approve_enabled as enabled from public.payout_release_controls where id = 1
      `;
      expect(flag0.enabled).toBe(false);
      const aal1 = await asUser(sql, USER_OWNER, "aal1", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.set_limit_auto_approve_enabled(true, 'owner note') as result
        `;
        return row.result;
      });
      expect(aal1).toMatchObject({ ok: false, error: "mfa_required" });
      const admin = await asUser(sql, USER_ADMIN, "aal2", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.set_limit_auto_approve_enabled(true, 'admin note') as result
        `;
        return row.result;
      });
      expect(admin).toMatchObject({ ok: false, error: "forbidden" });
      const on = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.set_limit_auto_approve_enabled(true, 'turn the rule on') as result
        `;
        return row.result;
      });
      expect(on).toMatchObject({ ok: true });
      const again = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.set_limit_auto_approve_enabled(true, 'turn the rule on again') as result
        `;
        return row.result;
      });
      expect(again.ok).toBe(true);
      const [flagOn] = await sql<{ enabled: boolean; release_enabled: boolean; paused: boolean }[]>`
        select limit_auto_approve_enabled as enabled, release_enabled, paused
        from public.payout_release_controls where id = 1
      `;
      expect(flagOn).toMatchObject({ enabled: true, release_enabled: false, paused: false });
      expect(await auditCount(sql, "limit_auto.switch")).toBe(2);
      const off = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.set_limit_auto_approve_enabled(false, 'turn the rule off') as result
        `;
        return row.result;
      });
      expect(off.ok).toBe(true);
      await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        await tx`select public.set_limit_auto_approve_enabled(false, 'turn the rule off again')`;
      });
      const [flagOff] = await sql<{ enabled: boolean }[]>`
        select limit_auto_approve_enabled as enabled from public.payout_release_controls where id = 1
      `;
      expect(flagOff.enabled).toBe(false);
      const view = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.limit_auto_rule_view() as result
        `;
        return row.result;
      });
      expect(view).toMatchObject({ ok: true, enabled: false });
      const hidden = await asUser(sql, USER_OWNER, "aal1", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.limit_auto_rule_view() as result
        `;
        return row.result;
      });
      expect(hidden).toMatchObject({ ok: false, error: "mfa_required", enabled: false });
      await sql`delete from public.payout_release_controls where id = 1`;
      const missing = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: SwitchResult }[]>`
          select public.set_limit_auto_approve_enabled(true, 'no row') as result
        `;
        return row.result;
      });
      expect(missing).toMatchObject({ ok: false, error: "controls_missing" });
      const [rows] = await sql<{ n: number }[]>`select count(*)::int as n from public.payout_release_controls`;
      expect(rows.n).toBe(0);
      expect(seeded.profile(USER_OWNER).length).toBeGreaterThan(0);
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("queues one owner summary per Accra day only when an automatic approval happened", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await resetAndMigrate(sql);
      await seed(sql);
      await addAskEvent(sql);
      const day = "2026-12-07 12:00:00+00";
      const [none] = await sql<{ result: { ok?: boolean; queued?: boolean } }[]>`
        select public.queue_limit_auto_daily_summary(${day}::timestamptz) as result
      `;
      expect(none.result).toMatchObject({ ok: true, queued: false });
      const [empty] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'limit_auto_daily_summary'
      `;
      expect(empty.n).toBe(0);
      await sql`
        insert into public.limit_requests (
          id, organizer_id, event_id, asked_pesewas, status, decision_source, decided_at
        ) values (
          '15151515-1515-4515-8515-151515151515'::uuid,
          ${ORG}::uuid, ${EVENT}::uuid, 800000, 'approved', 'system',
          '2026-12-07 08:00:00+00'::timestamptz
        )
      `;
      await sql`update public.payout_release_controls set limit_auto_approve_enabled = false where id = 1`;
      const [queued] = await sql<{ result: { ok?: boolean; queued?: boolean; already?: boolean } }[]>`
        select public.queue_limit_auto_daily_summary(${day}::timestamptz) as result
      `;
      expect(queued.result).toMatchObject({ ok: true, queued: true, already: false });
      const [again] = await sql<{ result: { queued?: boolean; already?: boolean } }[]>`
        select public.queue_limit_auto_daily_summary(${day}::timestamptz) as result
      `;
      expect(again.result).toMatchObject({ queued: true, already: true });
      const [mail] = await sql<{ n: number; dedupe_key: string; subject: string; text: string; owner_to: boolean }[]>`
        select count(*)::int as n,
          min(dedupe_key) as dedupe_key,
          min(payload->>'subject') as subject,
          min(payload->>'text') as text,
          bool_and(
            (payload->>'to') = (
              select u.email
              from public.profiles p
              join auth.users u on u.id = p.user_id
              where p.is_platform_owner
              limit 1
            )
          ) as owner_to
        from public.outbox_messages
        where channel = 'email' and template_id = 'limit_auto_daily_summary'
      `;
      expect(mail.n).toBe(1);
      expect(mail.dedupe_key).toBe("limit-auto-daily:2026-12-07");
      expect(mail.subject).toBe("Automatic sales-limit approvals");
      expect(mail.text).toBe("Automatic sales-limit approvals on 2026-12-07 (Africa/Accra): 1.");
      expect(mail.owner_to).toBe(true);
      const [otherDay] = await sql<{ result: { queued?: boolean } }[]>`
        select public.queue_limit_auto_daily_summary('2026-12-06 12:00:00+00'::timestamptz) as result
      `;
      expect(otherDay.result.queued).toBe(false);
    });
    expect(error).toBeUndefined();
  }, 120_000);

  it("grants the worker functions to service_role and the switch to authenticated only", async () => {
    const error = await run(databaseUrl!, async (sql) => {
      await resetAndMigrate(sql);
      const [grants] = await sql<Record<string, boolean>[]>`
        select
          has_function_privilege('anon', 'public.auto_approve_limit_requests(int)', 'execute') as anon_auto,
          has_function_privilege('authenticated', 'public.auto_approve_limit_requests(int)', 'execute') as auth_auto,
          has_function_privilege('service_role', 'public.auto_approve_limit_requests(int)', 'execute') as svc_auto,
          has_function_privilege('anon', 'private.auto_approve_limit_requests(int)', 'execute') as anon_priv_auto,
          has_function_privilege('authenticated', 'private.auto_approve_limit_requests(int)', 'execute') as auth_priv_auto,
          has_function_privilege('service_role', 'private.auto_approve_limit_requests(int)', 'execute') as svc_priv_auto,
          has_function_privilege('anon', 'public.queue_limit_auto_daily_summary(timestamptz)', 'execute') as anon_sum,
          has_function_privilege('authenticated', 'public.queue_limit_auto_daily_summary(timestamptz)', 'execute') as auth_sum,
          has_function_privilege('service_role', 'public.queue_limit_auto_daily_summary(timestamptz)', 'execute') as svc_sum,
          has_function_privilege('service_role', 'private.queue_limit_auto_daily_summary(timestamptz)', 'execute') as svc_priv_sum,
          has_function_privilege('anon', 'public.set_limit_auto_approve_enabled(boolean,text)', 'execute') as anon_set,
          has_function_privilege('authenticated', 'public.set_limit_auto_approve_enabled(boolean,text)', 'execute') as auth_set,
          has_function_privilege('service_role', 'public.set_limit_auto_approve_enabled(boolean,text)', 'execute') as svc_set,
          has_function_privilege('anon', 'public.limit_auto_rule_view()', 'execute') as anon_view,
          has_function_privilege('authenticated', 'public.limit_auto_rule_view()', 'execute') as auth_view,
          has_function_privilege('service_role', 'public.limit_auto_rule_view()', 'execute') as svc_view,
          has_function_privilege('service_role', 'private.limit_auto_data_reasons(uuid,uuid,int)', 'execute') as svc_reasons
      `;
      expect(grants).toEqual({
        anon_auto: false,
        auth_auto: false,
        svc_auto: true,
        anon_priv_auto: false,
        auth_priv_auto: false,
        svc_priv_auto: true,
        anon_sum: false,
        auth_sum: false,
        svc_sum: true,
        svc_priv_sum: true,
        anon_set: false,
        auth_set: true,
        svc_set: false,
        anon_view: false,
        auth_view: true,
        svc_view: false,
        svc_reasons: false,
      });
      const defs = await sql<{ name: string; prosecdef: boolean; empty_path: boolean }[]>`
        select n.nspname || '.' || p.proname as name,
          p.prosecdef,
          exists (
            select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
            where cfg in ('search_path=', 'search_path=""')
          ) as empty_path
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where (n.nspname, p.proname) in (
          ('public', 'auto_approve_limit_requests'),
          ('private', 'auto_approve_limit_requests'),
          ('public', 'queue_limit_auto_daily_summary'),
          ('private', 'queue_limit_auto_daily_summary'),
          ('public', 'set_limit_auto_approve_enabled'),
          ('public', 'limit_auto_rule_view'),
          ('private', 'limit_auto_data_reasons')
        )
        order by 1
      `;
      expect(defs).toEqual([
        { name: "private.auto_approve_limit_requests", prosecdef: true, empty_path: true },
        { name: "private.limit_auto_data_reasons", prosecdef: true, empty_path: true },
        { name: "private.queue_limit_auto_daily_summary", prosecdef: true, empty_path: true },
        { name: "public.auto_approve_limit_requests", prosecdef: false, empty_path: true },
        { name: "public.limit_auto_rule_view", prosecdef: true, empty_path: true },
        { name: "public.queue_limit_auto_daily_summary", prosecdef: false, empty_path: true },
        { name: "public.set_limit_auto_approve_enabled", prosecdef: true, empty_path: true },
      ]);
    });
    expect(error).toBeUndefined();
  }, 120_000);
});
