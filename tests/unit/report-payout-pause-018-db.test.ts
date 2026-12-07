import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { describe, expect, it } from "vitest";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/postgres";
const ORG = "44444444-4444-4444-4444-444444444444";
const EVENT = "11111111-1111-4111-8111-111111111111";
const EVENT_B = "11111111-1111-4111-8111-111111111112";
const RELEASE_EVENT = "11111111-1111-4111-8111-111111111118";
const TIER = "22222222-2222-4222-8222-222222222222";
const TIER_B = "22222222-2222-4222-8222-222222222223";
const TIER_FREE = "22222222-2222-4222-8222-222222222224";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const USER_ADMIN = "cccccccc-cccc-cccc-cccc-ccccccccccc3";
const USER_OWNER = "dddddddd-dddd-dddd-dddd-ddddddddddd4";
const SECRET_DETAILS = "SECRET-REPORT-BODY-018";
const SECRET_CONTACT = "secret018@example.test";
const PAUSE_REASON =
  "Daily report limit reached. Payouts for this event are paused while My Ticket reviews it. Ticket sales continue.";

type Json = { ok?: boolean; error?: string; id?: string; reason?: string; decision?: string };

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
  await sql`update public.profiles set is_platform_owner = true, display_name = 'Owner Ama' where user_id = ${USER_OWNER}::uuid`;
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
    values (${ORG}::uuid, ${profile(USER_A)}::uuid, 'limit-a', 'Limit A', 300000, false)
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
  return profile(USER_OWNER);
}

async function asUser<T>(sql: postgres.Sql, userId: string, aal: string, fn: (tx: postgres.TransactionSql) => Promise<T>) {
  return sql.begin(async (tx) => {
    await tx.unsafe(`select set_config('request.jwt.claim.sub', '${userId}', true)`);
    await tx.unsafe(`select set_config('request.jwt.claims', '{"aal":"${aal}","sub":"${userId}"}', true)`);
    await tx.unsafe(`set local role authenticated`);
    return fn(tx);
  });
}

async function fileReport(sql: postgres.Sql, eventId: string, details = SECRET_DETAILS, contact: string | null = SECRET_CONTACT) {
  const [row] = await sql<{ result: Json }[]>`
    select public.submit_event_report(${eventId}::uuid, 'scam'::text, ${details}::text, ${contact}::text) as result
  `;
  return row.result;
}

async function parkReports(sql: postgres.Sql, eventId: string, count: number, age: string) {
  for (let i = 0; i < count; i += 1) {
    await sql`
      insert into public.reports (event_id, organizer_id, report_type, details, contact, status, created_at)
      values (
        ${eventId}::uuid, ${ORG}::uuid, 'scam', ${SECRET_DETAILS}, ${SECRET_CONTACT}, 'open',
        pg_catalog.now() - ${age}::interval
      )
    `;
  }
}

async function freezeCount(sql: postgres.Sql, eventId: string) {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.payout_freezes
    where event_id = ${eventId}::uuid and lifted_at is null
  `;
  return row.n;
}

async function enableRelease(sql: postgres.Sql) {
  await sql`update public.payout_release_controls set release_enabled = true, paused = false where id = 1`;
}

async function release(sql: postgres.Sql, eventId: string) {
  const [row] = await sql<{ result: Json }[]>`
    select public.release_event_payout(${eventId}::uuid) as result
  `;
  return row.result;
}

const databaseUrl = localUrl(url);
const readyDb = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !readyDb) {
    describe("018 report payout pause", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(readyDb, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!readyDb)("018 report payout pause", fn);
}

suite(() => {
  it("creates one system freeze on the 20th accepted report, not the 19th, and not the hour cap", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      for (let i = 0; i < 3; i += 1) {
        const filed = await fileReport(sql, EVENT_B, `Hour report ${i} with a private note`, null);
        expect(filed.ok, JSON.stringify(filed)).toBe(true);
      }
      const blocked = await fileReport(sql, EVENT_B, "Fourth hour report", null);
      expect(blocked.error).toBe("rate_limit");
      expect(await freezeCount(sql, EVENT_B)).toBe(0);

      await parkReports(sql, EVENT, 19, "2 hours");
      expect(await freezeCount(sql, EVENT)).toBe(0);
      const twentieth = await fileReport(sql, EVENT);
      expect(twentieth.ok, JSON.stringify(twentieth)).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);

      const [row] = await sql<{ source: string; frozen_by: string | null; reason: string }[]>`
        select source, frozen_by, reason from public.payout_freezes
        where event_id = ${EVENT}::uuid and lifted_at is null
      `;
      expect(row.source).toBe("system");
      expect(row.frozen_by).toBeNull();
      expect(row.reason).toBe(PAUSE_REASON);
      expect(row.reason).not.toContain(SECRET_DETAILS);
      expect(row.reason).not.toContain(SECRET_CONTACT);
      expect(row.reason).not.toMatch(/\b20\b/);

      const notices = await sql<{ template_id: string; payload: { to?: string; text?: string } }[]>`
        select template_id, payload from public.outbox_messages where template_id = 'event_payout_paused'
      `;
      expect(notices).toHaveLength(1);
      expect(notices[0].payload.to).toBe("organiser-a@example.test");
      expect(notices[0].payload.text).toBe(
        "Payouts for Ask night are paused while My Ticket reviews it. Ticket sales continue. You will hear back.",
      );
      expect(notices[0].payload.text).not.toContain(SECRET_DETAILS);
      expect(notices[0].payload.text).not.toContain(SECRET_CONTACT);
      expect(notices[0].payload.text).not.toContain("scam");
      expect(notices[0].payload.text).not.toMatch(/\b20\b/);

      const audits = await sql<{ actor_id: string | null; actor_type: string; metadata: { reason?: string } }[]>`
        select actor_id, actor_type, metadata from public.audit_log
        where action = 'payout.freeze' and resource = 'payout_freeze'
      `;
      expect(audits).toHaveLength(1);
      expect(audits[0].actor_type).toBe("system");
      expect(audits[0].actor_id).toBeNull();
      expect(JSON.stringify(audits[0].metadata)).not.toContain(SECRET_DETAILS);
      expect(JSON.stringify(audits[0].metadata)).not.toContain(SECRET_CONTACT);

      const [holds] = await sql<{ n: number }[]>`select count(*)::int as n from public.sales_holds`;
      expect(holds.n).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("pauses on a refused daily cap, stays one row, and still accepts a report when a freeze already exists", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      await parkReports(sql, EVENT_B, 19, "2 hours");
      const ownerFreeze = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${EVENT_B}::uuid, 'Owner already paused this event') as result
        `;
        return row.result;
      });
      expect(ownerFreeze.ok, JSON.stringify(ownerFreeze)).toBe(true);
      const filed = await fileReport(sql, EVENT_B);
      expect(filed.ok, JSON.stringify(filed)).toBe(true);
      expect(await freezeCount(sql, EVENT_B)).toBe(1);

      await parkReports(sql, EVENT, 20, "30 minutes");
      const first = await fileReport(sql, EVENT);
      expect(first.ok).toBe(false);
      expect(first.error).toBe("rate_limit");
      expect(await freezeCount(sql, EVENT)).toBe(1);
      const second = await fileReport(sql, EVENT);
      expect(second.error).toBe("rate_limit");
      expect(await freezeCount(sql, EVENT)).toBe(1);
      const [notices] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'event_payout_paused'
      `;
      expect(notices.n).toBe(1);
      const [systemRow] = await sql<{ source: string; frozen_by: string | null }[]>`
        select source, frozen_by from public.payout_freezes
        where event_id = ${EVENT}::uuid and lifted_at is null
      `;
      expect(systemRow.source).toBe("system");
      expect(systemRow.frozen_by).toBeNull();
      const [ownerRow] = await sql<{ source: string }[]>`
        select source from public.payout_freezes
        where event_id = ${EVENT_B}::uuid and lifted_at is null
      `;
      expect(ownerRow.source).toBe("owner");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("pauses only that event, leaves sales open, and still adds an event row beside an organiser freeze", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const wide = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.freeze_payouts(${ORG}::uuid, null::uuid, 'Owner paused the organiser') as result
        `;
        return row.result;
      });
      expect(wide.ok, JSON.stringify(wide)).toBe(true);
      await parkReports(sql, EVENT, 19, "2 hours");
      expect((await fileReport(sql, EVENT)).ok).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);
      const liftedWide = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.unfreeze_payouts(${ORG}::uuid, null::uuid, 'Lift only the organiser freeze') as result
        `;
        return row.result;
      });
      expect(liftedWide.ok, JSON.stringify(liftedWide)).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);
      expect(await freezeCount(sql, EVENT_B)).toBe(0);

      await enableRelease(sql);
      const paused = await release(sql, EVENT);
      expect(paused.reason).toBe("payouts_frozen");
      const other = await release(sql, EVENT_B);
      expect(other.reason).not.toBe("payouts_frozen");

      const [held] = await sql<{ result: Json }[]>`
        select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, 'hold-key-pause-00001') as result
      `;
      expect(held.result.ok, JSON.stringify(held.result)).toBe(true);
      const [free] = await sql<{ result: Json }[]>`
        select public.free_claim(
          ${EVENT}::uuid, ${TIER_FREE}::uuid, 1, 'Ama Mensah', '+233240000001', 'free-claim-pause-0001'
        ) as result
      `;
      expect(free.result.ok, JSON.stringify(free.result)).toBe(true);
      expect(free.result.error).toBeUndefined();

      const again = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.freeze_payouts(${ORG}::uuid, null::uuid, 'Organiser-wide after the event pause') as result
        `;
        return row.result;
      });
      expect(again.ok, JSON.stringify(again)).toBe(true);
      const [wideCount] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.payout_freezes
        where organizer_id = ${ORG}::uuid and event_id is null and lifted_at is null
      `;
      expect(wideCount.n).toBe(1);
      expect(await freezeCount(sql, EVENT)).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("lets only an owner with aal2 and a reason lift the pause", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      await parkReports(sql, EVENT, 19, "2 hours");
      expect((await fileReport(sql, EVENT)).ok).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);

      const reports = await sql<{ id: string }[]>`select id from public.reports where event_id = ${EVENT}::uuid`;
      for (const report of reports) {
        const closed = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
          const [row] = await tx<{ result: Json }[]>`
            select public.resolve_event_report(${report.id}::uuid, 'closed'::text, 'Closed without lifting payouts') as result
          `;
          return row.result;
        });
        expect(closed.ok, JSON.stringify(closed)).toBe(true);
      }
      expect(await freezeCount(sql, EVENT)).toBe(1);

      await sql`
        update public.reports set created_at = pg_catalog.now() - interval '25 hours'
        where event_id = ${EVENT}::uuid
      `;
      await sql`
        update public.payout_freezes set frozen_at = pg_catalog.now() - interval '48 hours'
        where event_id = ${EVENT}::uuid
      `;
      const later = await fileReport(sql, EVENT, "A report after the window", null);
      expect(later.ok, JSON.stringify(later)).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);

      const password = await asUser(sql, USER_OWNER, "aal1", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.unfreeze_payouts(${ORG}::uuid, ${EVENT}::uuid, 'Try without the authenticator') as result
        `;
        return row.result;
      });
      expect(password.error).toBe("mfa_required");
      const stranger = await asUser(sql, USER_ADMIN, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.unfreeze_payouts(${ORG}::uuid, ${EVENT}::uuid, 'A non-owner tries to lift it') as result
        `;
        return row.result;
      });
      expect(stranger.error).toBe("forbidden");
      const blank = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.unfreeze_payouts(${ORG}::uuid, ${EVENT}::uuid, '   ') as result
        `;
        return row.result;
      });
      expect(blank.error).toBe("reason_required");
      expect(await freezeCount(sql, EVENT)).toBe(1);

      const lifted = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.unfreeze_payouts(${ORG}::uuid, ${EVENT}::uuid, 'Owner reviewed the event') as result
        `;
        return row.result;
      });
      expect(lifted.ok, JSON.stringify(lifted)).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("holds a lift until a new 20th report, and still pauses an event already at 20", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);

      await parkReports(sql, EVENT_B, 20, "30 minutes");
      const shipped = await fileReport(sql, EVENT_B);
      expect(shipped.error).toBe("rate_limit");
      expect(await freezeCount(sql, EVENT_B)).toBe(1);

      await parkReports(sql, EVENT, 19, "2 hours");
      expect((await fileReport(sql, EVENT)).ok).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);
      const lifted = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.unfreeze_payouts(${ORG}::uuid, ${EVENT}::uuid, 'Owner reviewed this pause') as result
        `;
        return row.result;
      });
      expect(lifted.ok, JSON.stringify(lifted)).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(0);
      const refused = await fileReport(sql, EVENT);
      expect(refused.error).toBe("rate_limit");
      expect(await freezeCount(sql, EVENT)).toBe(0);

      await sql`
        update public.reports set created_at = pg_catalog.now() - interval '25 hours'
        where event_id = ${EVENT}::uuid
      `;
      await parkReports(sql, EVENT, 19, "2 hours");
      expect((await fileReport(sql, EVENT)).ok).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);
      const [systemRows] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.payout_freezes
        where event_id = ${EVENT}::uuid and source = 'system'
      `;
      expect(systemRows.n).toBe(2);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("stops claim and transfer approval for a system event freeze", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      await parkReports(sql, EVENT, 19, "2 hours");
      expect((await fileReport(sql, EVENT)).ok).toBe(true);
      expect(await freezeCount(sql, EVENT)).toBe(1);
      await enableRelease(sql);

      const schedule = async (eventId: string, reference: string) => {
        const [payout] = await sql<{ id: string }[]>`
          insert into public.payouts (organizer_id, event_id, amount_pesewas)
          values (${ORG}::uuid, ${eventId}::uuid, 40000)
          returning id
        `;
        await sql`
          insert into public.payout_transfers (
            payout_id, organizer_id, reference, status, amount_pesewas, recipient_code
          ) values (
            ${payout.id}::uuid, ${ORG}::uuid, ${reference}, 'scheduled', 40000, 'RCP_test_momo'
          )
        `;
      };
      await schedule(EVENT, "po-018-paused");
      await schedule(EVENT_B, "po-018-open");

      const claimed = await sql<{ reference: string }[]>`
        select reference from public.claim_scheduled_transfers()
      `;
      const [chunk] = await sql<{ won: boolean }[]>`
        select public.claim_transfer_chunk('po-018-paused') as won
      `;
      const [decision] = await sql<{ result: Json }[]>`
        select public.decide_transfer_approval(
          'po-018-paused', 40000, 'RCP_test_momo', ${ORG}::uuid
        ) as result
      `;
      const [pausedRow] = await sql<{ status: string }[]>`
        select status from public.payout_transfers where reference = 'po-018-paused'
      `;
      expect(claimed.map((row) => row.reference)).not.toContain("po-018-paused");
      expect(claimed.map((row) => row.reference)).toContain("po-018-open");
      expect(chunk.won).toBe(false);
      expect(decision.result.reason).toBe("payouts_frozen");
      expect(pausedRow.status).toBe("scheduled");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("keeps the owner freeze path requiring frozen_by", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const ownerProfile = await seed(sql);
      const [column] = await sql<{ n: number }[]>`
        select count(*)::int as n from information_schema.columns
        where table_schema = 'public' and table_name = 'payout_freezes' and column_name = 'source'
      `;
      expect(column.n).toBe(1);
      const frozen = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.freeze_payouts(${ORG}::uuid, ${EVENT}::uuid, 'Owner freeze still writes a person') as result
        `;
        return row.result;
      });
      expect(frozen.ok, JSON.stringify(frozen)).toBe(true);
      const [row] = await sql<{ source: string; frozen_by: string }[]>`
        select source, frozen_by from public.payout_freezes
        where event_id = ${EVENT}::uuid and lifted_at is null
      `;
      expect(row.source).toBe("owner");
      expect(row.frozen_by).toBe(ownerProfile);
      let rejected = false;
      try {
        await sql`
          insert into public.payout_freezes (organizer_id, event_id, reason, frozen_by, source)
          values (${ORG}::uuid, ${EVENT_B}::uuid, 'Missing person', null, 'owner')
        `;
      } catch {
        rejected = true;
      }
      expect(rejected).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("lets the owner record checked_by, and blocks aal1, non-owners, a blank reason, and anon", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const ownerProfile = await seed(sql);
      await sql`
        insert into public.events (
          id, organizer_id, title, slug, status, visibility, payout_mode, starts_at, ends_at
        ) values (
          ${RELEASE_EVENT}::uuid, ${ORG}::uuid, 'Ended night', 'ended-night',
          'published'::public.event_status, 'public', 'hold_transfer'::public.payout_mode,
          pg_catalog.now() + interval '6 days', pg_catalog.now() + interval '7 days'
        )
      `;
      const tier = "22222222-2222-4222-8222-222222222228";
      await sql`
        insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
        values (${tier}::uuid, ${RELEASE_EVENT}::uuid, 'General', 1000, 10)
      `;
      const [order] = await sql<{ id: string }[]>`
        insert into public.orders (
          organizer_id, event_id, status, buyer_name, buyer_phone, currency,
          face_value_pesewas, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas
        ) values (
          ${ORG}::uuid, ${RELEASE_EVENT}::uuid, 'paid', 'Ama Mensah', '+233240000099', 'GHS',
          1000, 1000, 100, 50, 1150
        ) returning id
      `;
      await sql`
        insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
        values (${order.id}::uuid, ${tier}::uuid, 1, 1000, 1, 1000)
      `;
      const [ticket] = await sql<{ id: string }[]>`
        insert into public.tickets (order_id, event_id, revocation)
        values (${order.id}::uuid, ${RELEASE_EVENT}::uuid, 0) returning id
      `;
      await sql`
        insert into public.ticket_scans (ticket_id, method, admitted, counts_as_qr, client_scan_id)
        values (${ticket.id}::uuid, 'qr', true, true, 'qr-018-release')
      `;
      await sql`
        update public.events
        set starts_at = pg_catalog.now() - interval '240 hours',
            ends_at = pg_catalog.now() - interval '73 hours'
        where id = ${RELEASE_EVENT}::uuid
      `;
      await sql`
        insert into public.payout_accounts (
          organizer_id, kind, account_number, bank_code, account_name, network,
          recipient_code, test_mode, status, created_at
        ) values (
          ${ORG}::uuid, 'momo', '0244000142', 'MTN', 'Limit A', 'mtn',
          'RCP_test_momo', true, 'verified', pg_catalog.now() - interval '1000 hours'
        )
      `;
      await sql`
        update public.payout_accounts
        set last_changed_at = pg_catalog.now() - interval '1000 hours'
        where organizer_id = ${ORG}::uuid
      `;
      await sql`
        insert into public.organizer_verifications (organizer_id, ghana_card_verified_at, name_matches, checked_by)
        values (${ORG}::uuid, pg_catalog.now(), true, '')
      `;
      await enableRelease(sql);
      const before = await release(sql, RELEASE_EVENT);
      expect(before.reason, JSON.stringify(before)).toBe("name_mismatch");
      const [reasonsBefore] = await sql<{ reasons: string[] }[]>`
        select private.limit_auto_data_reasons(${ORG}::uuid, ${EVENT}::uuid, 100000) as reasons
      `;
      expect(reasonsBefore.reasons).toContain("names_unverified");

      const [proc] = await sql<{ proc: string | null }[]>`
        select to_regprocedure('public.record_organizer_name_check(uuid,boolean,text)')::text as proc
      `;
      expect(proc.proc).not.toBeNull();

      const password = await asUser(sql, USER_OWNER, "aal1", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.record_organizer_name_check(${ORG}::uuid, true, 'Checked the name') as result
        `;
        return row.result;
      });
      expect(password.error).toBe("mfa_required");
      const stranger = await asUser(sql, USER_ADMIN, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.record_organizer_name_check(${ORG}::uuid, true, 'Checked the name') as result
        `;
        return row.result;
      });
      expect(stranger.error).toBe("forbidden");
      const blank = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.record_organizer_name_check(${ORG}::uuid, true, '  ') as result
        `;
        return row.result;
      });
      expect(blank.error).toBe("reason_required");

      await sql`update public.profiles set display_name = '   ' where user_id = ${USER_OWNER}::uuid`;
      const nameless = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.record_organizer_name_check(${ORG}::uuid, true, 'Checked the name') as result
        `;
        return row.result;
      });
      expect(nameless.error).toBe("name_required");
      await sql`update public.profiles set display_name = 'Owner Ama' where user_id = ${USER_OWNER}::uuid`;

      let anonDenied = false;
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(`set local role anon`);
          await tx`select public.record_organizer_name_check(${ORG}::uuid, true, 'Checked the name')`;
        });
      } catch (error) {
        anonDenied = /permission denied/i.test(String(error));
      }
      expect(anonDenied).toBe(true);

      const saved = await asUser(sql, USER_OWNER, "aal2", async (tx) => {
        const [row] = await tx<{ result: Json }[]>`
          select public.record_organizer_name_check(${ORG}::uuid, true, 'Names match the organiser') as result
        `;
        return row.result;
      });
      expect(saved.ok, JSON.stringify(saved)).toBe(true);
      const [check] = await sql<{ ghana_card_verified_at: Date | null; name_matches: boolean; checked_by: string }[]>`
        select ghana_card_verified_at, name_matches, checked_by
        from public.organizer_verifications where organizer_id = ${ORG}::uuid
      `;
      expect(check.ghana_card_verified_at).toBeTruthy();
      expect(check.name_matches).toBe(true);
      expect(check.checked_by).toBe("Owner Ama");
      const [audit] = await sql<{ actor_id: string; actor_type: string }[]>`
        select actor_id, actor_type from public.audit_log
        where action = 'organizer.name_check'
        order by created_at desc limit 1
      `;
      expect(audit.actor_type).toBe("user");
      expect(audit.actor_id).toBe(ownerProfile);

      const after = await release(sql, RELEASE_EVENT);
      expect(after.reason, JSON.stringify(after)).not.toBe("name_mismatch");
      const [reasonsAfter] = await sql<{ reasons: string[] }[]>`
        select private.limit_auto_data_reasons(${ORG}::uuid, ${EVENT}::uuid, 100000) as reasons
      `;
      expect(reasonsAfter.reasons).not.toContain("names_unverified");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);

  it("keeps an empty search_path and does not grant the new writes to anon", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const fns = await sql<{ nspname: string; proname: string; prosecdef: boolean; empty_path: boolean }[]>`
        select n.nspname, p.proname, p.prosecdef,
          exists (
            select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
            where cfg in ('search_path=', 'search_path=""')
          ) as empty_path
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where (n.nspname, p.proname) in (
          ('public', 'record_organizer_name_check'),
          ('private', 'pause_event_payout_for_daily_reports'),
          ('public', 'submit_event_report'),
          ('public', 'admin_payout_snapshot')
        )
      `;
      expect(fns).toHaveLength(4);
      expect(fns.every((fn) => fn.prosecdef && fn.empty_path)).toBe(true);
      const checks: { role: string; fn: string; allowed: boolean }[] = [
        { role: "anon", fn: "public.record_organizer_name_check(uuid,boolean,text)", allowed: false },
        { role: "authenticated", fn: "public.record_organizer_name_check(uuid,boolean,text)", allowed: true },
        { role: "service_role", fn: "public.record_organizer_name_check(uuid,boolean,text)", allowed: false },
        { role: "anon", fn: "private.pause_event_payout_for_daily_reports(uuid,uuid)", allowed: false },
        { role: "authenticated", fn: "private.pause_event_payout_for_daily_reports(uuid,uuid)", allowed: false },
        { role: "service_role", fn: "private.pause_event_payout_for_daily_reports(uuid,uuid)", allowed: false },
        { role: "anon", fn: "public.submit_event_report(uuid,text,text,text)", allowed: false },
        { role: "authenticated", fn: "public.submit_event_report(uuid,text,text,text)", allowed: false },
        { role: "service_role", fn: "public.submit_event_report(uuid,text,text,text)", allowed: true },
      ];
      for (const check of checks) {
        const [row] = await sql<{ ok: boolean }[]>`
          select has_function_privilege(${check.role}, ${check.fn}, 'EXECUTE') as ok
        `;
        expect(row.ok, `${check.role} ${check.fn}`).toBe(check.allowed);
      }
      let insertDenied = false;
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(`set local role anon`);
          await tx`
            insert into public.payout_freezes (organizer_id, reason, frozen_by)
            values (${ORG}::uuid, 'nope', ${ORG}::uuid)
          `;
        });
      } catch (error) {
        insertDenied = /permission denied/i.test(String(error));
      }
      expect(insertDenied).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 180_000);
});
