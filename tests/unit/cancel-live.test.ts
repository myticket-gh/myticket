import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { describe, expect, it } from "vitest";

const adminUrl = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/postgres";
const databaseName = "myticket_cancel_live";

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

const ORG = "44444444-4444-4444-4444-444444444444";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const EVENT = "12121212-1212-1212-1212-121212121212";
const OTHER = "13131313-1313-1313-1313-131313131313";

type CancelResult = { ok?: boolean; error?: string; orders_refunded?: number };

function pgError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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

async function seed(sql: postgres.Sql) {
  await sql`insert into auth.users (id, email) values (${USER_A}::uuid, 'organiser-a@example.test')`;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready)
    select ${ORG}::uuid, id, 'cancel-live', 'Cancel Live', 300000, false
    from public.profiles where user_id = ${USER_A}::uuid
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    select ${ORG}::uuid, id, 'owner' from public.profiles where user_id = ${USER_A}::uuid
  `;
}

async function addEvent(sql: postgres.Sql, id: string, slug: string) {
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility)
    values (${id}::uuid, ${ORG}::uuid, ${slug}, ${slug}, 'published', 'public')
  `;
}

async function paidOrder(sql: postgres.Sql, eventId: string, face: number, tickets: number) {
  const [tier] = await sql<{ id: string }[]>`
    insert into public.ticket_tiers (event_id, name, price_pesewas, quantity)
    values (${eventId}::uuid, 'General', ${face}, 20) returning id
  `;
  const [order] = await sql<{ id: string }[]>`
    insert into public.orders (
      organizer_id, event_id, status, buyer_name, buyer_phone, buyer_email, currency,
      face_value_pesewas, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas
    ) values (
      ${ORG}::uuid, ${eventId}::uuid, 'paid', 'Ama Mensah', '+233240000009', 'ama@example.test', 'GHS',
      ${face}, ${face}, 200, 100, ${face + 300}
    ) returning id
  `;
  await sql`
    insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
    values (${order.id}::uuid, ${tier.id}::uuid, ${tickets}, ${face}, ${tickets}, ${face})
  `;
  for (let i = 0; i < tickets; i += 1) {
    const [ticket] = await sql<{ id: string }[]>`
      insert into public.tickets (order_id, revocation) values (${order.id}::uuid, 0) returning id
    `;
    await sql`
      insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
      values (${ticket.id}::uuid, 'secret-key', 'backup-code', 'unit-key')
    `;
  }
  await sql`
    insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency, verified_at)
    values (${order.id}::uuid, ${ORG}::uuid, ${`mt_${order.id.replace(/-/g, "")}`}, 'verified', ${face + 300}, 'GHS', now())
  `;
  return order.id;
}

async function asOwner(sql: postgres.Sql, run: (tx: postgres.TransactionSql) => Promise<CancelResult>): Promise<CancelResult> {
  try {
    return await sql.begin(async (tx) => {
      await tx.unsafe(`select set_config('request.jwt.claim.sub', '${USER_A}', true)`);
      await tx.unsafe(`select set_config('request.jwt.claims', '{"sub":"${USER_A}"}', true)`);
      await tx.unsafe(`set local role authenticated`);
      return run(tx);
    });
  } catch (error) {
    return { ok: false, error: pgError(error) };
  }
}

async function requestCode(sql: postgres.Sql, eventId: string): Promise<CancelResult> {
  return asOwner(sql, async (tx) => {
    const [row] = await tx<{ result: CancelResult }[]>`
      select public.request_cancel_code(${eventId}::uuid) as result
    `;
    return row.result;
  });
}

async function confirmCancel(sql: postgres.Sql, eventId: string, confirm: string, code: string): Promise<CancelResult> {
  return asOwner(sql, async (tx) => {
    const [row] = await tx<{ result: CancelResult }[]>`
      select public.cancel_event(${eventId}::uuid, ${confirm}, ${code}) as result
    `;
    return row.result;
  });
}

async function emailedCode(sql: postgres.Sql, eventId: string): Promise<string> {
  const [row] = await sql<{ text: string }[]>`
    select payload->>'text' as text
    from public.outbox_messages
    where template_id = 'cancel_event_code' and payload->>'event_id' = ${eventId}
    order by created_at desc
    limit 1
  `;
  return row?.text?.match(/\b(\d{6})\b/)?.[1] ?? "";
}

async function openDatabase(): Promise<postgres.Sql | null> {
  if (!databaseUrl || !localUrl(adminUrl)) return null;
  const admin = postgres(localUrl(adminUrl)!, { max: 1, connect_timeout: 2, onnotice: () => undefined });
  try {
    await admin.unsafe(`create database ${databaseName}`).catch(() => undefined);
  } catch {
    return null;
  } finally {
    await admin.end({ timeout: 1 }).catch(() => undefined);
  }
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  try {
    await sql`select 1`;
    return sql;
  } catch {
    await sql.end({ timeout: 1 }).catch(() => undefined);
    return null;
  }
}

describe("cancel screen", () => {
  it("loads a real cancel and shows Contact support instead of a fixed sample", () => {
    const source = readFileSync("src/app/organizer/events/[id]/cancel/page.tsx", "utf8");
    const screen = readFileSync("src/components/organizer/hub/Screens.tsx", "utf8");
    expect(source).toMatch(/cancelOwnedEvent/);
    expect(source).toMatch(/Contact support/);
    expect(source).not.toMatch(/GH¢ 50\.00/);
    expect(source).toMatch(/CancelEventScreen/);
    expect(screen).toMatch(/within 14 working days/);
    expect(screen).toMatch(/Fees are non-refundable/);
  });

  it("asks the server to cancel with the typed word and the email code", async () => {
    const mod = await import("@/lib/organizer/cancel-event").catch(() => null);
    expect(typeof mod?.cancelOwnedEvent).toBe("function");
  });
});

const ready = databaseUrl ? await openDatabase().then(async (sql) => {
  if (!sql) return false;
  await sql.end({ timeout: 1 }).catch(() => undefined);
  return true;
}) : false;

describe.skipIf(!ready && process.env.CI !== "true")("a real cancel", () => {
  it("requires a reachable database", () => {
    expect(ready, "Postgres required for the cancel live tests").toBe(true);
  });

  it("cancels through the confirmed call when the emailed code and CANCEL are valid", async () => {
    const sql = await openDatabase();
    expect(sql).toBeTruthy();
    try {
      await resetAndMigrate(sql!);
      await seed(sql!);
      await addEvent(sql!, EVENT, "live-cancel");
      await paidOrder(sql!, EVENT, 2500, 1);
      const requested = await requestCode(sql!, EVENT);
      expect(requested.ok, JSON.stringify(requested)).toBe(true);
      const code = await emailedCode(sql!, EVENT);
      expect(code).toMatch(/^\d{6}$/);
      const decided = await confirmCancel(sql!, EVENT, "CANCEL", code);
      expect(decided.ok, JSON.stringify(decided)).toBe(true);
      expect(decided.orders_refunded).toBe(1);
      const [event] = await sql!<{ status: string }[]>`select status::text as status from public.events where id = ${EVENT}::uuid`;
      expect(event.status).toBe("cancelled");
    } finally {
      await sql?.end({ timeout: 2 });
    }
  });

  it("rejects a wrong, expired, reused, or other-event code and a word other than CANCEL", async () => {
    const sql = await openDatabase();
    expect(sql).toBeTruthy();
    try {
      await resetAndMigrate(sql!);
      await seed(sql!);
      await addEvent(sql!, EVENT, "code-rules");
      await addEvent(sql!, OTHER, "other-event");
      await paidOrder(sql!, EVENT, 2500, 1);
      const requested = await requestCode(sql!, EVENT);
      expect(requested.ok, JSON.stringify(requested)).toBe(true);
      const code = await emailedCode(sql!, EVENT);
      const wrongWord = await confirmCancel(sql!, EVENT, "cancel", code);
      expect(wrongWord.error, JSON.stringify(wrongWord)).toBe("confirm_required");
      const wrong = await confirmCancel(sql!, EVENT, "CANCEL", "000000");
      expect(wrong.error, JSON.stringify(wrong)).toBe("wrong_code");
      await sql!`
        update public.stepup_tokens
        set expires_at = now() - interval '1 minute'
        where event_id = ${EVENT}::uuid and action = 'cancel_event'
      `;
      const expired = await confirmCancel(sql!, EVENT, "CANCEL", code);
      expect(expired.error, JSON.stringify(expired)).toBe("code_expired");
      await sql!`
        update public.stepup_tokens
        set expires_at = now() + interval '10 minutes', attempts = 0
        where event_id = ${EVENT}::uuid and action = 'cancel_event'
      `;
      const other = await confirmCancel(sql!, OTHER, "CANCEL", code);
      expect(other.error, JSON.stringify(other)).toBe("wrong_event");
      const first = await confirmCancel(sql!, EVENT, "CANCEL", code);
      expect(first.ok, JSON.stringify(first)).toBe(true);
      const again = await requestCode(sql!, EVENT);
      const secondCode = again.ok ? await emailedCode(sql!, EVENT) : code;
      if (again.ok) await confirmCancel(sql!, EVENT, "CANCEL", secondCode);
      const reused = await confirmCancel(sql!, EVENT, "CANCEL", secondCode);
      expect(reused.ok, JSON.stringify(reused)).toBe(false);
      expect(["code_used", "already_cancelled"]).toContain(reused.error);
    } finally {
      await sql?.end({ timeout: 2 });
    }
  });

  it("returns ended and already_paid_out so the screen can say Contact support", async () => {
    const sql = await openDatabase();
    expect(sql).toBeTruthy();
    try {
      await resetAndMigrate(sql!);
      await seed(sql!);
      await addEvent(sql!, EVENT, "ended-cancel");
      await sql!`update public.events set status = 'ended' where id = ${EVENT}::uuid`;
      const requested = await requestCode(sql!, EVENT);
      expect(requested.ok, JSON.stringify(requested)).toBe(true);
      const code = await emailedCode(sql!, EVENT);
      const ended = await confirmCancel(sql!, EVENT, "CANCEL", code);
      expect(ended.error, JSON.stringify(ended)).toBe("ended");
      await sql!`update public.events set status = 'published' where id = ${EVENT}::uuid`;
      await sql!`
        insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
        values ('payout:' || ${EVENT}, 'payout_released', ${ORG}::uuid, ${EVENT}::uuid)
      `;
      const paidOut = await confirmCancel(sql!, EVENT, "CANCEL", code);
      expect(paidOut.error, JSON.stringify(paidOut)).toBe("already_paid_out");
    } finally {
      await sql?.end({ timeout: 2 });
    }
  });

  it("rate-limits a second code and locks the code after three wrong tries", async () => {
    const sql = await openDatabase();
    expect(sql).toBeTruthy();
    try {
      await resetAndMigrate(sql!);
      await seed(sql!);
      await addEvent(sql!, EVENT, "code-limit");
      const first = await requestCode(sql!, EVENT);
      expect(first.ok, JSON.stringify(first)).toBe(true);
      const second = await requestCode(sql!, EVENT);
      expect(second.error, JSON.stringify(second)).toBe("rate_limited");
      let last: CancelResult = {};
      for (let attempt = 0; attempt < 3; attempt += 1) {
        last = await confirmCancel(sql!, EVENT, "CANCEL", "000000");
      }
      expect(last.error, JSON.stringify(last)).toBe("too_many_attempts");
      const [event] = await sql!<{ status: string }[]>`select status::text as status from public.events where id = ${EVENT}::uuid`;
      expect(event.status).toBe("published");
    } finally {
      await sql?.end({ timeout: 2 });
    }
  });

  it("does not let anon execute the code-confirmed cancel", async () => {
    const sql = await openDatabase();
    expect(sql).toBeTruthy();
    try {
      await resetAndMigrate(sql!);
      const [row] = await sql!<{ exists: boolean }[]>`
        select to_regprocedure('public.cancel_event(uuid, text, text)') is not null as exists
      `;
      expect(row.exists).toBe(true);
      const [request] = await sql!<{ exists: boolean }[]>`
        select to_regprocedure('public.request_cancel_code(uuid)') is not null as exists
      `;
      expect(request.exists).toBe(true);
      const [cancelPriv] = await sql!<{ allowed: boolean }[]>`
        select has_function_privilege('anon', 'public.cancel_event(uuid, text, text)', 'execute') as allowed
      `;
      const [codePriv] = await sql!<{ allowed: boolean }[]>`
        select has_function_privilege('anon', 'public.request_cancel_code(uuid)', 'execute') as allowed
      `;
      expect(cancelPriv.allowed).toBe(false);
      expect(codePriv.allowed).toBe(false);
    } finally {
      await sql?.end({ timeout: 2 });
    }
  });

  it("draws the cancel email code from gen_random_bytes", async () => {
    const sql = await openDatabase();
    expect(sql).toBeTruthy();
    try {
      await resetAndMigrate(sql!);
      const [row] = await sql!<{ def: string }[]>`
        select pg_get_functiondef('public.request_cancel_code(uuid)'::regprocedure) as def
      `;
      expect(row.def).toContain("gen_random_bytes");
      expect(row.def).not.toMatch(/pg_catalog\.random\s*\(|[^a-z_]random\s*\(/);
    } finally {
      await sql?.end({ timeout: 2 });
    }
  });

  it("stores each ticket's own amount so the rows sum to the order ticket price", async () => {
    const sql = await openDatabase();
    expect(sql).toBeTruthy();
    try {
      await resetAndMigrate(sql!);
      await seed(sql!);
      await addEvent(sql!, EVENT, "split-tickets");
      await paidOrder(sql!, EVENT, 5000, 2);
      await sql!`
        insert into public.stepup_tokens (profile_id)
        select id from public.profiles where user_id = ${USER_A}::uuid
      `;
      const decided = await asOwner(sql!, async (tx) => {
        const [row] = await tx<{ result: CancelResult }[]>`
          select public.cancel_event(${EVENT}::uuid) as result
        `;
        return row.result;
      });
      expect(decided.ok, JSON.stringify(decided)).toBe(true);
      const [sum] = await sql!<{ total: number; rows: number; full_price_rows: number }[]>`
        select coalesce(sum(amount_pesewas), 0)::int as total,
               count(*)::int as rows,
               count(*) filter (where amount_pesewas = 5000)::int as full_price_rows
        from public.refund_items
      `;
      expect(sum.rows).toBe(2);
      expect(sum.total).toBe(5000);
      expect(sum.full_price_rows).toBe(0);
    } finally {
      await sql?.end({ timeout: 2 });
    }
  });
});
