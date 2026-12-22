import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { checkRateLimit } from "@/lib/rate-limit/check";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

const adminUrl = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/postgres";
const databaseName = "myticket_rate_limit_atomic";

function localUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.replace(/^postgresql:/, "postgres:"));
    if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) return null;
    return raw;
  } catch {
    return null;
  }
}

const databaseUrl = (() => {
  const raw = localUrl(adminUrl);
  if (!raw) return null;
  const parsed = new URL(raw.replace(/^postgresql:/, "postgres:"));
  parsed.pathname = `/${databaseName}`;
  return parsed.toString().replace(/^postgres:/, "postgresql:");
})();

function preprocess(name: string, source: string): string {
  if (!name.includes("20251201000006")) return source;
  return source
    .replace(/create extension if not exists pg_cron with schema extensions;/g, "select 1;")
    .replace(/do \$net\$[\s\S]*?\$net\$;/g, "select 1;");
}

async function reachable(): Promise<boolean> {
  if (!databaseUrl) return false;
  const sql = postgres(adminUrl, { max: 1, connect_timeout: 2 });
  try {
    await sql`select 1 as ok`;
    const existing = await sql<{ datname: string }[]>`select datname from pg_database where datname = ${databaseName}`;
    if (existing.length === 0) await sql.unsafe(`create database ${databaseName}`);
    return true;
  } catch {
    return false;
  } finally {
    await sql.end({ timeout: 1 }).catch(() => undefined);
  }
}

const ready = await reachable();

describe.skipIf(!ready)("atomic bump_rate_limit against local Postgres", () => {
  let sql: postgres.Sql;

  beforeAll(async () => {
    sql = postgres(databaseUrl!, { max: 8, connect_timeout: 5, onnotice: () => undefined });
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
  }, 120_000);

  afterAll(async () => {
    await sql?.end({ timeout: 2 }).catch(() => undefined);
  });

  it("enforces the limit atomically across concurrent bumps", async () => {
    const bucket = `atomic-concurrent-${Date.now()}`;
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        sql.begin(async (tx) => {
          await tx.unsafe("set local role service_role");
          const rows = await tx<{ result: { allowed: boolean; remaining: number } }[]>`
            select public.bump_rate_limit(${bucket}, 5, 60) as result
          `;
          return rows[0]?.result;
        }),
      ),
    );
    const allowed = results.filter((row) => row?.allowed).length;
    expect(allowed).toBe(5);
    const [row] = await sql<{ count: number }[]>`
      select coalesce(sum(count), 0)::int as count from public.rate_limits where key = ${bucket}
    `;
    expect(row.count).toBe(12);
  });

  it("resets the counter after the window expires", async () => {
    const bucket = `atomic-reset-${Date.now()}`;
    const first = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      const rows = await tx<{ result: { allowed: boolean } }[]>`
        select public.bump_rate_limit(${bucket}, 1, 1) as result
      `;
      return rows[0]?.result;
    });
    const second = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      const rows = await tx<{ result: { allowed: boolean; retry_after_seconds: number } }[]>`
        select public.bump_rate_limit(${bucket}, 1, 1) as result
      `;
      return rows[0]?.result;
    });
    expect(first?.allowed).toBe(true);
    expect(second?.allowed).toBe(false);
    expect(second?.retry_after_seconds).toBeGreaterThanOrEqual(1);
    await sql`select pg_sleep(1.1)`;
    const after = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      const rows = await tx<{ result: { allowed: boolean } }[]>`
        select public.bump_rate_limit(${bucket}, 1, 1) as result
      `;
      return rows[0]?.result;
    });
    expect(after?.allowed).toBe(true);
  });

  it("denies anon execute on bump_rate_limit", async () => {
    await expect(
      sql.begin(async (tx) => {
        await tx.unsafe("set local role anon");
        await tx`select public.bump_rate_limit('anon-bucket', 1, 60)`;
      }),
    ).rejects.toThrow(/permission denied|42501/i);
  });

  it("lets checkRateLimit consume the RPC through a service-style client", async () => {
    const bucketKey = `rpc-client-${Date.now()}`;
    const client = {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        expect(fn).toBe("bump_rate_limit");
        const rows = await sql.begin(async (tx) => {
          await tx.unsafe("set local role service_role");
          return tx<{ result: unknown }[]>`
            select public.bump_rate_limit(
              ${String(args.p_bucket)},
              ${Number(args.p_limit)},
              ${Number(args.p_window_seconds)}
            ) as result
          `;
        });
        return { data: rows[0]?.result ?? null, error: null };
      },
    };
    const first = await checkRateLimit(client as never, {
      key: bucketKey,
      action: "live",
      limit: 1,
      windowSeconds: 60,
    });
    const second = await checkRateLimit(client as never, {
      key: bucketKey,
      action: "live",
      limit: 1,
      windowSeconds: 60,
    });
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(false);
    expect(second.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});
