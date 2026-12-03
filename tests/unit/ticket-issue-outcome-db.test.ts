import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * In-hold payment stays paid with zero tickets until issueTickets finishes.
 * A thrown issue must not leave outcome = issued.
 */
const holder = vi.hoisted(() => ({ sql: null as postgres.Sql | null }));

const RPC: Record<string, Array<[string, string]>> = {
  order_for_ticket_issue: [["p_reference", "text"]],
  list_issued_tickets: [["p_order_id", "uuid"]],
  insert_issued_ticket: [
    ["p_order_id", "uuid"],
    ["p_seq", "int"],
    ["p_event_id", "uuid"],
    ["p_tier_id", "uuid"],
    ["p_holder_name", "text"],
    ["p_public_token", "text"],
    ["p_public_key", "text"],
    ["p_private_ciphertext", "text"],
    ["p_key_id", "text"],
    ["p_backup_ciphertext", "text"],
    ["p_fixed_qr", "boolean"],
  ],
  enqueue_outbox: [
    ["p_channel", "text"],
    ["p_template", "text"],
    ["p_payload", "jsonb"],
  ],
  set_ticket_backup_hash: [
    ["p_token", "text"],
    ["p_hash", "text"],
  ],
  note_tickets_issued: [["p_reference", "text"]],
};

async function callRpc(name: string, args: Record<string, unknown>) {
  const spec = RPC[name];
  const sql = holder.sql;
  if (!spec || !sql) return { data: null, error: { message: name } };
  const values = spec.map(([key]) => args[key]);
  const casts = spec.map(([, cast], index) => `$${index + 1}::${cast}`).join(", ");
  try {
    const rows = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      return tx.unsafe(`select public.${name}(${casts}) as result`, values as never[]);
    });
    return { data: rows[0]?.result ?? null, error: null };
  } catch (err) {
    return { data: null, error: { message: err instanceof Error ? err.message : "db" } };
  }
}

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    rpc: (name: string, args: Record<string, unknown>) => callRpc(name, args),
  }),
}));

const databaseUrl = "postgresql://postgres@127.0.0.1:5432/myticket_ticket_issue";
const wrappingKey = `test:${Buffer.alloc(32, 4).toString("base64url")}`;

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
    await admin.unsafe("create database myticket_ticket_issue").catch(() => undefined);
    return true;
  } catch {
    return false;
  } finally {
    await admin.end({ timeout: 1 }).catch(() => undefined);
  }
}

const ready = await reachable();

describe.skipIf(!ready)("ticket issue outcome database", () => {
  const sql = postgres(databaseUrl, { max: 4, onnotice: () => undefined });

  beforeAll(async () => {
    holder.sql = sql;
    await resetAndMigrate(sql);
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", wrappingKey);
    await sql`
      insert into auth.users (id, email)
      values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa11', 'example-organiser-issue@example.test')
    `;
    const [profile] = await sql<{ id: string }[]>`
      select id from public.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa11'
    `;
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values ('44444444-4444-4444-4444-444444444411', ${profile.id}, 'example-issue', 'Example Issue')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, starts_at, venue_name, fixed_qr)
      values (
        '66666666-6666-6666-6666-666666666611',
        '44444444-4444-4444-4444-444444444411',
        'Example Issue Night',
        'example-issue',
        'published',
        'public',
        true,
        now(),
        'Example Yard',
        false
      )
    `;
    await sql`
      insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity, admits_count)
      values ('12121212-1212-1212-1212-121212121211', '66666666-6666-6666-6666-666666666611', 'General', 10000, 20, 1)
    `;
  }, 120_000);

  afterAll(async () => {
    holder.sql = null;
    await sql.end({ timeout: 2 });
  });

  async function payOne(key: string) {
    const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
      select public.create_hold(
        '66666666-6666-6666-6666-666666666611'::uuid,
        '12121212-1212-1212-1212-121212121211'::uuid,
        1,
        ${key}
      ) as create_hold
    `;
    expect(held.create_hold.ok).toBe(true);
    const [attempt] = await sql<{ create_payment_attempt: { ok: boolean; reference: string; amount_pesewas: number } }[]>`
      select public.create_payment_attempt(
        ${held.create_hold.order_id}::uuid,
        ${`${key}-pay`},
        'momo',
        'mtn',
        'Ama Mensah',
        '+233241110077',
        'ama@example.test'
      ) as create_payment_attempt
    `;
    const reference = attempt.create_payment_attempt.reference;
    const amount = attempt.create_payment_attempt.amount_pesewas;
    const [paid] = await sql<{ mark_order_paid: { result: string } }[]>`
      select public.mark_order_paid(${reference}, ${amount}, 'GHS') as mark_order_paid
    `;
    return { reference, orderId: held.create_hold.order_id, paid: paid.mark_order_paid };
  }

  it("leaves an in-hold payment paid with zero tickets", async () => {
    const { orderId, paid } = await payOne("issue-db-hold-key-01");
    expect(paid.result).toBe("paid");
    const [order] = await sql<{ status: string; outcome: string }[]>`
      select status, outcome from public.orders where id = ${orderId}::uuid
    `;
    expect(order.status).toBe("paid");
    expect(order.outcome).toBe("paid");
    const [count] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.tickets where order_id = ${orderId}::uuid
    `;
    expect(count.n).toBe(0);
  });

  it("sets issued only after issueTickets creates the matching rows", async () => {
    const { issueTickets } = await import("@/lib/tickets/issue");
    const { reference, orderId } = await payOne("issue-db-rows-key-01");
    await sql`update public.orders set outcome = 'paid' where id = ${orderId}::uuid`;
    const issued = await issueTickets(reference);
    expect(issued.tickets).toHaveLength(1);
    const [order] = await sql<{ outcome: string }[]>`
      select outcome from public.orders where id = ${orderId}::uuid
    `;
    expect(order.outcome).toBe("issued");
    const [count] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.tickets where order_id = ${orderId}::uuid
    `;
    expect(count.n).toBe(issued.tickets.length);
    await expect(
      sql.begin(async (tx) => {
        await tx.unsafe("set local role anon");
        return tx`select public.note_tickets_issued(${reference})`;
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("does not leave issued when issue throws, and a later issue still completes", async () => {
    const { issueTickets } = await import("@/lib/tickets/issue");
    const { reference, orderId } = await payOne("issue-db-throw-key-01");
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", "");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "");
    try {
      await expect(issueTickets(reference)).rejects.toThrow(/ticket_key_missing/);
    } finally {
      vi.stubEnv("APP_ENV", "local");
      vi.stubEnv("ENVIRONMENT", "local");
      vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
      vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", wrappingKey);
    }
    const [afterThrow] = await sql<{ outcome: string; n: number }[]>`
      select o.outcome, (select count(*)::int from public.tickets t where t.order_id = o.id) as n
      from public.orders o where o.id = ${orderId}::uuid
    `;
    expect(afterThrow.n).toBe(0);
    expect(afterThrow.outcome).not.toBe("issued");
    const issued = await issueTickets(reference);
    expect(issued.tickets).toHaveLength(1);
    const [after] = await sql<{ outcome: string }[]>`
      select outcome from public.orders where id = ${orderId}::uuid
    `;
    expect(after.outcome).toBe("issued");
  });

  it("issues a full set when the order was already marked issued with zero tickets", async () => {
    const { issueTickets } = await import("@/lib/tickets/issue");
    const { reference, orderId } = await payOne("issue-db-already-issued-01");
    await sql`update public.orders set status = 'paid', outcome = 'issued' where id = ${orderId}::uuid`;
    const [before] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.tickets where order_id = ${orderId}::uuid
    `;
    expect(before.n).toBe(0);
    const issued = await issueTickets(reference);
    expect(issued.tickets).toHaveLength(1);
    const [order] = await sql<{ outcome: string; n: number }[]>`
      select o.outcome, (select count(*)::int from public.tickets t where t.order_id = o.id) as n
      from public.orders o where o.id = ${orderId}::uuid
    `;
    expect(order.n).toBe(issued.tickets.length);
    expect(order.outcome).toBe("issued");
  });

  it("does not set issued when a refund commits while the note is waiting on the order", async () => {
    const { issueTickets } = await import("@/lib/tickets/issue");
    const { reference, orderId } = await payOne("issue-db-refund-race-01");
    const issued = await issueTickets(reference);
    expect(issued.tickets).toHaveLength(1);

    let releaseLock = () => undefined as void;
    const locked = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    let commitRefund = () => undefined as void;
    const refundReady = new Promise<void>((resolve) => {
      commitRefund = resolve;
    });
    const refunded = sql.begin(async (tx) => {
      await tx`select id from public.orders where id = ${orderId}::uuid for update`;
      await tx`
        update public.orders
           set status = 'refunded', outcome = 'late_refund'
         where id = ${orderId}::uuid
      `;
      releaseLock();
      await refundReady;
    });
    await locked;

    const noting = sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      return tx<{ result: { ok?: boolean; outcome?: string } }[]>`
        select public.note_tickets_issued(${reference}) as result
      `;
    });
    const deadline = Date.now() + 4_000;
    let waiting = false;
    while (Date.now() < deadline) {
      const waits = await sql<{ n: number }[]>`
        select count(*)::int as n
        from pg_stat_activity
        where wait_event_type = 'Lock'
          and query like '%note_tickets_issued%'
          and pid <> pg_backend_pid()
      `;
      if (waits[0]?.n) {
        waiting = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(waiting).toBe(true);
    commitRefund();
    await noting;
    await refunded;

    const [order] = await sql<{ status: string; outcome: string }[]>`
      select status, outcome from public.orders where id = ${orderId}::uuid
    `;
    expect(order.status).toBe("refunded");
    expect(order.outcome).not.toBe("issued");
    expect(order.outcome).toBe("late_refund");
  }, 20_000);
});
