import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/myticket_slice1";
const OWNER = "outbox-owner-1";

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
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()) {
    await sql.unsafe(preprocess(name, readFileSync(path.join(dir, name), "utf8")));
  }
}

function missingFunction(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("does not exist") || message.includes("No function matches");
}

async function insertPending(sql: postgres.Sql) {
  const [row] = await sql<{ id: string }[]>`
    insert into public.outbox_messages (channel, template_id, payload, status)
    values (
      'email',
      'ticket_confirmation',
      ${sql.json({ to: "buyer@example.test", subject: "Your ticket", text: "Open the ticket page" })},
      'pending'
    )
    returning id
  `;
  return row.id;
}

async function claim(sql: postgres.Sql) {
  const [row] = await sql<{ result: { id?: string }[] }[]>`
    select public.claim_email_outbox(20, ${OWNER}) as result
  `;
  return Array.isArray(row.result) ? row.result : [];
}

async function finish(sql: postgres.Sql, id: string, ok: boolean, error?: string) {
  if (!ok && error) {
    try {
      await sql`select public.finish_email_outbox(${id}::uuid, false, ${OWNER}, ${error})`;
      return;
    } catch (caught) {
      if (!missingFunction(caught)) throw caught;
    }
  }
  await sql`select public.finish_email_outbox(${id}::uuid, ${ok}, ${OWNER})`;
}

async function readLastError(sql: postgres.Sql, id: string): Promise<string | null> {
  try {
    const [row] = await sql<{ last_error: string | null }[]>`
      select last_error from public.outbox_messages where id = ${id}::uuid
    `;
    return row?.last_error ?? null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("last_error")) return null;
    throw error;
  }
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("email outbox backoff", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("email outbox backoff", fn);
}

suite(() => {
  it("backs off a failed send and does not claim it before next_try_at", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertPending(sql);
      const claimed = await claim(sql);
      expect(claimed.some((row) => row.id === id)).toBe(true);
      await finish(sql, id, false, "503 resend_error");
      const [row] = await sql<{ status: string; tries: number; next_try_at: Date | null; lease_owner: string | null }[]>`
        select status, tries, next_try_at, lease_owner from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("pending");
      expect(row.tries).toBe(1);
      expect(row.lease_owner).toBeNull();
      expect(row.next_try_at).not.toBeNull();
      expect(new Date(row.next_try_at ?? 0).getTime()).toBeGreaterThan(Date.now());
      expect(await readLastError(sql, id)).toContain("503");

      await sql`
        update public.outbox_messages
        set lease_expires_at = now() - interval '1 minute'
        where id = ${id}::uuid and status = 'leased'
      `;
      await sql`select public.sweep_expired_outbox_leases()`;
      const again = await claim(sql);
      expect(again.some((item) => item.id === id)).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("stops after five failures and never claims a dead row", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertPending(sql);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await sql`
          update public.outbox_messages
          set next_try_at = now() - interval '1 minute'
          where id = ${id}::uuid and status = 'pending'
        `;
        await claim(sql);
        await finish(sql, id, false, "500 resend_error");
      }
      const [row] = await sql<{ status: string }[]>`
        select status from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("dead");
      await sql`
        update public.outbox_messages
        set lease_expires_at = now() - interval '1 minute'
        where id = ${id}::uuid and status = 'leased'
      `;
      await sql`select public.sweep_expired_outbox_leases()`;
      const again = await claim(sql);
      expect(again.some((item) => item.id === id)).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("replays the email backoff migration and still classifies a 4xx", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const source = readFileSync(
        path.join(process.cwd(), "supabase/migrations/20251203220000_outbox_failure_backoff.sql"),
        "utf8",
      );
      await sql.unsafe(source);
      const id = await insertPending(sql);
      await claim(sql);
      await finish(sql, id, false, "403 validation_error");
      const [row] = await sql<{ status: string }[]>`
        select status from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("dead");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("keeps a permanent 4xx dead when the error text contains an address", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertPending(sql);
      await claim(sql);
      await finish(sql, id, false, "403 buyer@example.test");
      const [row] = await sql<{ status: string }[]>`
        select status from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("dead");
      const stored = await readLastError(sql, id);
      expect(stored).toContain("403");
      expect(stored).not.toContain("@");
      expect(stored).not.toContain("buyer@example.test");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("marks a permanent 4xx dead on the first failure", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertPending(sql);
      await claim(sql);
      await finish(sql, id, false, "403 validation_error");
      const [row] = await sql<{ status: string; tries: number }[]>`
        select status, tries from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("dead");
      expect(row.tries).toBe(1);
      expect(await readLastError(sql, id)).toContain("403");
      const again = await claim(sql);
      expect(again.some((item) => item.id === id)).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("retries a 429 instead of marking it dead", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertPending(sql);
      await claim(sql);
      await finish(sql, id, false, "429 rate_limit");
      const [row] = await sql<{ status: string; tries: number }[]>`
        select status, tries from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("pending");
      expect(row.tries).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("still marks a successful send sent and clears the lease", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertPending(sql);
      await claim(sql);
      await finish(sql, id, true);
      const [row] = await sql<{ status: string; lease_owner: string | null }[]>`
        select status, lease_owner from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("sent");
      expect(row.lease_owner).toBeNull();
      const [grant] = await sql<{ anon_finish: boolean; service_finish: boolean }[]>`
        select
          has_function_privilege('anon', 'public.finish_email_outbox(uuid,boolean,text,text)', 'execute') as anon_finish,
          has_function_privilege('service_role', 'public.finish_email_outbox(uuid,boolean,text,text)', 'execute') as service_finish
      `;
      expect(grant.anon_finish).toBe(false);
      expect(grant.service_finish).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);
});

const WA_OWNER = "wa-owner-01";
const STUCK_MIGRATION = "20251203230000_legacy_stuck_email.sql";

async function insertWhatsapp(sql: postgres.Sql) {
  const [row] = await sql<{ id: string }[]>`
    insert into public.outbox_messages (channel, template_id, payload, status)
    values ('whatsapp', 'wa_review', ${sql.json({ to: "233200000099", body: "Which ticket?" })}, 'pending')
    returning id
  `;
  return row.id;
}

async function claimWhatsapp(sql: postgres.Sql) {
  const [row] = await sql<{ result: { id?: string }[] }[]>`
    select public.claim_whatsapp_outbox(20, ${WA_OWNER}) as result
  `;
  return Array.isArray(row.result) ? row.result : [];
}

async function finishWhatsapp(sql: postgres.Sql, id: string, ok: boolean, error?: string) {
  if (!ok && error) {
    try {
      await sql`select public.finish_whatsapp_outbox(${id}::uuid, false, ${WA_OWNER}, ${error})`;
      return;
    } catch (caught) {
      if (!missingFunction(caught)) throw caught;
    }
  }
  await sql`select public.finish_whatsapp_outbox(${id}::uuid, ${ok}, ${WA_OWNER})`;
}

async function replayStuckMigration(sql: postgres.Sql) {
  const file = path.join(process.cwd(), "supabase/migrations", STUCK_MIGRATION);
  if (!existsSync(file)) return;
  const source = readFileSync(file, "utf8");
  await sql.unsafe(source);
  await sql.unsafe(source);
}

suite(() => {
  it("backs off a failed WhatsApp send and does not claim it before next_try_at", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertWhatsapp(sql);
      expect((await claimWhatsapp(sql)).some((row) => row.id === id)).toBe(true);
      await finishWhatsapp(sql, id, false, "503 graph_error");
      const [row] = await sql<{ status: string; tries: number; next_try_at: Date | null; lease_owner: string | null }[]>`
        select status, tries, next_try_at, lease_owner from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("pending");
      expect(row.tries).toBe(1);
      expect(row.lease_owner).toBeNull();
      expect(new Date(row.next_try_at ?? 0).getTime()).toBeGreaterThan(Date.now());
      expect(await readLastError(sql, id)).toContain("503");
      expect(await readLastError(sql, id)).not.toContain("233200000099");
      const again = await claimWhatsapp(sql);
      expect(again.some((item) => item.id === id)).toBe(false);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("keeps a WhatsApp 4xx dead when the error text contains an address", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertWhatsapp(sql);
      expect((await claimWhatsapp(sql)).some((row) => row.id === id)).toBe(true);
      await finishWhatsapp(sql, id, false, "403 buyer@example.test");
      const [row] = await sql<{ status: string }[]>`
        select status from public.outbox_messages where id = ${id}::uuid
      `;
      expect(row.status).toBe("dead");
      const stored = await readLastError(sql, id);
      expect(stored).toContain("403");
      expect(stored).not.toContain("@");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("stops a WhatsApp send after five failures and kills a permanent 4xx at once", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const id = await insertWhatsapp(sql);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await sql`
          update public.outbox_messages
          set next_try_at = now() - interval '1 minute'
          where id = ${id}::uuid and status = 'pending'
        `;
        await claimWhatsapp(sql);
        await finishWhatsapp(sql, id, false, "500 graph_error");
      }
      const [dead] = await sql<{ status: string }[]>`select status from public.outbox_messages where id = ${id}::uuid`;
      expect(dead.status).toBe("dead");

      const once = await insertWhatsapp(sql);
      await claimWhatsapp(sql);
      await finishWhatsapp(sql, once, false, "403 OAuthException");
      const [row] = await sql<{ status: string; tries: number }[]>`
        select status, tries from public.outbox_messages where id = ${once}::uuid
      `;
      expect(row.status).toBe("dead");
      expect(row.tries).toBe(1);
      expect(await readLastError(sql, once)).toContain("403");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);

  it("marks an already-stuck email dead and leaves other rows alone", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      const [stuck] = await sql<{ id: string }[]>`
        insert into public.outbox_messages (channel, template_id, payload, status, tries, next_try_at, lease_owner)
        values ('email', 'ticket_confirmation', ${sql.json({ to: "buyer@example.test", subject: "Ticket", text: "Open it" })}, 'leased', 20, null, 'old-worker')
        returning id
      `;
      const [young] = await sql<{ id: string }[]>`
        insert into public.outbox_messages (channel, template_id, payload, status, tries, lease_owner)
        values ('email', 'ticket_confirmation', ${sql.json({ to: "buyer@example.test", subject: "Ticket", text: "Open it" })}, 'leased', 4, 'old-worker')
        returning id
      `;
      const [pending] = await sql<{ id: string }[]>`
        insert into public.outbox_messages (channel, template_id, payload, status, tries)
        values ('email', 'ticket_confirmation', ${sql.json({ to: "buyer@example.test", subject: "Ticket", text: "Open it" })}, 'pending', 20)
        returning id
      `;
      const [chat] = await sql<{ id: string }[]>`
        insert into public.outbox_messages (channel, template_id, payload, status, tries, lease_owner)
        values ('whatsapp', 'wa_review', ${sql.json({ to: "233200000099", body: "hello" })}, 'leased', 20, 'old-worker')
        returning id
      `;
      await replayStuckMigration(sql);
      const rows = await sql<{ id: string; status: string; last_error: string | null }[]>`
        select id, status, last_error from public.outbox_messages
      `;
      const byId = new Map(rows.map((row) => [row.id, row]));
      expect(byId.get(stuck.id)?.status).toBe("dead");
      expect(byId.get(stuck.id)?.last_error).toBe("legacy_stuck_before_backoff");
      expect(byId.get(young.id)?.status).toBe("leased");
      expect(byId.get(pending.id)?.status).toBe("pending");
      expect(byId.get(chat.id)?.status).toBe("leased");
    } finally {
      await sql.end({ timeout: 2 });
    }
  }, 120_000);
});
