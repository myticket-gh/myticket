import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

/**
 * Empty search_path cannot see pgcrypto unless the call names schema extensions.
 * The guard reads the functions Postgres actually stored, not older migration files.
 */
const adminUrl = "postgresql://postgres@127.0.0.1:5432/postgres";
const databaseUrl = "postgresql://postgres@127.0.0.1:5432/myticket_stepup_ext";

const PGCYPTO_CALL = String.raw`(?:gen_random_bytes|digest|hmac|crypt|gen_salt|pgp_[a-z0-9_]+|uuid_generate_[a-z0-9_]+)\s*\(`;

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
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()) {
    await sql.unsafe(preprocess(name, readFileSync(path.join(dir, name), "utf8")));
  }
}

/** Same drop, roles, and auth stubs as resetAndMigrate, without installHostedPgcrypto. */
async function resetWithoutHostedPgcrypto(sql: postgres.Sql) {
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
}

function unqualifiedPgcryptoCalls(body: string): string[] {
  const code = body.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
  const hits: string[] = [];
  const qualified = new RegExp(String.raw`\bpublic\.${PGCYPTO_CALL}`, "gi");
  const bare = new RegExp(String.raw`(?<![\w.])${PGCYPTO_CALL}`, "gi");
  for (const match of code.match(qualified) ?? []) hits.push(match);
  for (const match of code.match(bare) ?? []) hits.push(match);
  return hits;
}

async function reachable(): Promise<boolean> {
  const admin = postgres(adminUrl, { max: 1, connect_timeout: 2, onnotice: () => undefined });
  try {
    await admin.unsafe("select 1");
    await admin.unsafe("create database myticket_stepup_ext").catch(() => undefined);
    return true;
  } catch {
    return false;
  } finally {
    await admin.end({ timeout: 1 }).catch(() => undefined);
  }
}

const ready = await reachable();
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("step-up extensions", () => {
      it("requires a reachable local Postgres", () => {
        expect(ready).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("step-up extensions", fn);
}

suite(() => {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  afterAll(async () => {
    await sql.end({ timeout: 2 });
  });

  it("keeps pgcrypto in extensions and not in public", async () => {
    await resetAndMigrate(sql);
    const [row] = await sql<{
      schema: string | null;
      public_bytes: boolean;
      public_digest: boolean;
      public_hmac: boolean;
      ext_bytes: boolean;
      ext_digest: boolean;
      ext_hmac: boolean;
    }[]>`
      select
        (select n.nspname
           from pg_extension e
           join pg_namespace n on n.oid = e.extnamespace
          where e.extname = 'pgcrypto') as schema,
        to_regprocedure('public.gen_random_bytes(integer)') is not null as public_bytes,
        to_regprocedure('public.digest(bytea, text)') is not null as public_digest,
        to_regprocedure('public.hmac(bytea, bytea, text)') is not null as public_hmac,
        to_regprocedure('extensions.gen_random_bytes(integer)') is not null as ext_bytes,
        to_regprocedure('extensions.digest(bytea, text)') is not null as ext_digest,
        to_regprocedure('extensions.hmac(bytea, bytea, text)') is not null as ext_hmac
    `;
    expect(row.schema).toBe("extensions");
    expect(row.public_bytes).toBe(false);
    expect(row.public_digest).toBe(false);
    expect(row.public_hmac).toBe(false);
    expect(row.ext_bytes).toBe(true);
    expect(row.ext_digest).toBe(true);
    expect(row.ext_hmac).toBe(true);
  });

  it("does not call public or unqualified pgcrypto from an empty search_path", async () => {
    await resetAndMigrate(sql);
    const rows = await sql<{ signature: string; body: string }[]>`
      select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as signature,
             p.prosrc as body
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and exists (
          select 1
          from unnest(coalesce(p.proconfig, array[]::text[])) as cfg
          where cfg ~ '^search_path='
            and btrim(replace(replace(substring(cfg from 'search_path=(.*)$'), '"', ''), '''', '')) = ''
        )
    `;
    const signatures = rows.map((row) => row.signature);
    expect(signatures).toContain("public.request_date_change_code(p_event_id uuid)");
    expect(signatures).toContain("public.request_cancel_code(p_event_id uuid)");
    expect(signatures).toContain(
      "public.change_event_date(p_event_id uuid, p_code text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)",
    );
    expect(signatures).toContain("public.cancel_event(p_event_id uuid, p_confirm text, p_code text)");
    expect(signatures).toContain("private.sync_gate_scans(p_session_hash text, p_body jsonb, p_proof_key text)");
    const offenders = rows.flatMap((row) =>
      unqualifiedPgcryptoCalls(row.body).map((call) => `${row.signature}: ${call}`),
    );
    expect(offenders, offenders.join("\n")).toEqual([]);
    const uuidUsers = rows.filter((row) => /\bgen_random_uuid\s*\(/.test(row.body)).map((row) => row.signature);
    expect(uuidUsers.length).toBeGreaterThan(0);
    expect(offenders.join("\n")).not.toContain("gen_random_uuid");
  });

  it("raises P0001 when the step-up migration finds pgcrypto outside extensions", async () => {
    const guardFile = "20251203200000_stepup_extension_schema.sql";
    await resetWithoutHostedPgcrypto(sql);
    const dir = path.join(process.cwd(), "supabase/migrations");
    const names = readdirSync(dir)
      .filter((file) => file.endsWith(".sql"))
      .sort();
    expect(names).toContain(guardFile);
    for (const name of names) {
      const source = preprocess(name, readFileSync(path.join(dir, name), "utf8"));
      if (name === guardFile) {
        await expect(sql.unsafe(source)).rejects.toMatchObject({
          code: "P0001",
          message: expect.stringContaining("pgcrypto must be installed in schema extensions"),
        });
        return;
      }
      await sql.unsafe(source);
    }
  });
});
