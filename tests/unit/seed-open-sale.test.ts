import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * The sample seed inserts one order the way foundations did, with no event.
 * After the sale trigger, a held order with no event must not abort seeding.
 */
const databaseUrl = "postgresql://postgres@127.0.0.1:5432/myticket_seed";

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
    await sql.unsafe(preprocess(name, readFileSync(path.join(dir, name), "utf8")));
  }
}

async function reachable(): Promise<boolean> {
  const admin = postgres("postgresql://postgres@127.0.0.1:5432/postgres", { max: 1, connect_timeout: 2, onnotice: () => undefined });
  try {
    await admin.unsafe("select 1");
    await admin.unsafe("create database myticket_seed").catch(() => undefined);
    return true;
  } catch {
    return false;
  } finally {
    await admin.end({ timeout: 1 }).catch(() => undefined);
  }
}

const ready = await reachable();

describe.skipIf(!ready)("sample seed and closed sales", () => {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });

  beforeAll(async () => {
    await resetAndMigrate(sql);
  }, 60_000);

  it("still refuses a held order that has no event", async () => {
    await expect(sql.unsafe(`
      insert into public.orders (id, status)
      values ('99999999-9999-9999-9999-999999999999', 'held')
    `)).rejects.toThrow(/not_on_sale/);
  });

  it("loads the sample order that has no event without raising not_on_sale", async () => {
    await sql.unsafe(`
      insert into auth.users (id) values ('33333333-3333-3333-3333-333333333333');
      delete from public.profiles where user_id = '33333333-3333-3333-3333-333333333333';
      insert into public.profiles (id, user_id, display_name)
      values ('33333333-3333-3333-3333-333333333333', '33333333-3333-3333-3333-333333333333', 'Buyer');
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'sample-org', 'Sample');
    `);
    const seed = readFileSync(path.join(process.cwd(), "supabase/seed.sql"), "utf8");
    const orderInsert = seed.slice(seed.indexOf("insert into public.orders"), seed.indexOf("on conflict (id) do nothing;", seed.indexOf("insert into public.orders")) + "on conflict (id) do nothing;".length);
    await sql.unsafe(orderInsert);
    const [row] = await sql<{ status: string; event_id: string | null }[]>`
      select status, event_id from public.orders where id = '88888888-8888-8888-8888-888888888888'
    `;
    expect(row?.event_id).toBeNull();
    expect(row?.status).not.toBe("held");
    expect(row?.status).not.toBe("paid");
  });
});
