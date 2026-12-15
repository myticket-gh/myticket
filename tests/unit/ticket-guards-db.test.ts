import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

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
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()) {
    await sql.unsafe(preprocess(name, readFileSync(path.join(dir, name), "utf8")));
  }
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("ticket refund and transfer guards", () => {
      it("requires a reachable DATABASE_URL", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("ticket refund and transfer guards", fn);
}

suite(() => {
  let sql: postgres.Sql;
  const user = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1";

  beforeAll(async () => {
    sql = postgres(databaseUrl!, { max: 1 });
    await resetAndMigrate(sql);
    await sql`insert into auth.users (id, email) values (${user}::uuid, 'guard@example.test')`;
  }, 180_000);

  afterAll(async () => {
    await sql?.end({ timeout: 2 });
  });

  async function seedTicket() {
    const [profile] = await sql<{ id: string }[]>`select id from public.profiles where user_id = ${user}::uuid`;
    const org = crypto.randomUUID();
    const event = crypto.randomUUID();
    const order = crypto.randomUUID();
    const ticket = crypto.randomUUID();
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values (${org}::uuid, ${profile.id}::uuid, ${`g-${org.slice(0, 8)}`}, 'Guard Org')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, ends_at)
      values (
        ${event}::uuid, ${org}::uuid, 'Guard Night', ${`e-${event.slice(0, 8)}`},
        'published', now() + interval '7 days'
      )
    `;
    await sql`
      insert into public.orders (id, organizer_id, event_id, status)
      values (${order}::uuid, ${org}::uuid, ${event}::uuid, 'paid')
    `;
    await sql`
      insert into public.tickets (id, order_id, event_id, public_token, revocation)
      values (${ticket}::uuid, ${order}::uuid, ${event}::uuid, ${ticket.replace(/-/g, "")}, 0)
    `;
    return { order, ticket };
  }

  it("voids the ticket when the order is refunded, so it is no longer valid", async () => {
    const { order, ticket } = await seedTicket();
    await sql`update public.orders set status = 'refunded' where id = ${order}::uuid`;
    const [row] = await sql<{ voided_at: string | null; revocation: number }[]>`
      select voided_at, revocation from public.tickets where id = ${ticket}::uuid
    `;
    expect(row.voided_at).toBeTruthy();
    expect(row.revocation).toBe(1);
  });

  it("refuses a second admitted scan and a transfer after that scan", async () => {
    const { ticket } = await seedTicket();
    await sql`
      insert into public.ticket_scans (ticket_id, client_scan_id, admitted, verdict)
      values (${ticket}::uuid, 'scan-1', true, 'valid')
    `;
    await expect(sql`
      insert into public.ticket_scans (ticket_id, client_scan_id, admitted, verdict)
      values (${ticket}::uuid, 'scan-2', true, 'valid')
    `).rejects.toThrow(/duplicate key|unique/i);
    await expect(sql`
      insert into public.ticket_transfers (ticket_id) values (${ticket}::uuid)
    `).rejects.toThrow(/ticket_already_used/);
  });

  it("refuses a transfer after a refund", async () => {
    const { order, ticket } = await seedTicket();
    await sql`update public.orders set status = 'refunded' where id = ${order}::uuid`;
    await expect(sql`
      insert into public.ticket_transfers (ticket_id) values (${ticket}::uuid)
    `).rejects.toThrow(/ticket_not_transferable/);
  });
});
