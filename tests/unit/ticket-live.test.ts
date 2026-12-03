import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Issues tickets through the real service_role role on local Postgres.
 * External HTTP is not called. A missing grant fails these tests.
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
  ticket_verify_material: [["p_token", "text"]],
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

const databaseUrl = "postgresql://postgres@127.0.0.1:5432/myticket_slice2";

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
    await admin.unsafe("create database myticket_slice2").catch(() => undefined);
    return true;
  } catch {
    return false;
  } finally {
    await admin.end({ timeout: 1 }).catch(() => undefined);
  }
}

const ready = await reachable();

describe.skipIf(!ready)("ticket database", () => {
  const sql = postgres(databaseUrl, { max: 8, onnotice: () => undefined });

  beforeAll(async () => {
    holder.sql = sql;
    await resetAndMigrate(sql);
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `test:${Buffer.alloc(32, 4).toString("base64url")}`);
  }, 60_000);

  afterAll(async () => {
    holder.sql = null;
    await sql.end({ timeout: 2 });
  });

  it("issues four crew tickets once, hides them from anon, and leases the email once", async () => {
    const { issueTickets } = await import("@/lib/tickets/issue");
    await sql`
      insert into auth.users (id, email)
      values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'example-organiser-a@example.test')
    `;
    const [profile] = await sql<{ id: string }[]>`
      select id from public.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'
    `;
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values ('44444444-4444-4444-4444-444444444444', ${profile.id}, 'example-a', 'Example A')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, starts_at, venue_name, fixed_qr)
      values (
        '66666666-6666-6666-6666-666666666666',
        '44444444-4444-4444-4444-444444444444',
        'Example Crew Night',
        'example-crew',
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
      values ('12121212-1212-1212-1212-121212121212', '66666666-6666-6666-6666-666666666666', 'Crew of 4', 90000, 10, 4)
    `;
    const [quoted] = await sql<{ buyer: number }[]>`
      select (private.quote_order_fees('[{"unit_price_pesewas":90000,"quantity":1,"admits_count":4}]'::jsonb)->>'buyer_total_pesewas')::int as buyer
    `;
    const [held] = await sql<{ create_hold: { ok: boolean; order_id: string } }[]>`
      select public.create_hold(
        '66666666-6666-6666-6666-666666666666'::uuid,
        '12121212-1212-1212-1212-121212121212'::uuid,
        1,
        'crew-live-key-0001'
      ) as create_hold
    `;
    expect(held.create_hold.ok).toBe(true);
    const [attempt] = await sql<{ create_payment_attempt: { ok: boolean; reference: string; amount_pesewas: number } }[]>`
      select public.create_payment_attempt(
        ${held.create_hold.order_id}::uuid,
        'crew-pay-0001',
        'momo',
        'mtn',
        'Ama Mensah',
        '+233241110000',
        'ama@example.test'
      ) as create_payment_attempt
    `;
    expect(attempt.create_payment_attempt.amount_pesewas).toBe(quoted.buyer);
    const [paid] = await sql<{ mark_order_paid: { result: string } }[]>`
      select public.mark_order_paid(${attempt.create_payment_attempt.reference}, ${quoted.buyer}, 'GHS') as mark_order_paid
    `;
    expect(paid.mark_order_paid.result).toBe("paid");

    const reference = attempt.create_payment_attempt.reference;
    const first = await issueTickets(reference);
    const second = await issueTickets(reference);
    expect(first.tickets).toHaveLength(4);
    expect(first.tickets[0]?.holderName).toBe("Ama Mensah");
    expect(first.tickets[3]?.holderName).toBe("Guest of Ama Mensah");
    expect(second.replay).toBe(true);
    expect(second.tickets.map((ticket) => ticket.token)).toEqual(first.tickets.map((ticket) => ticket.token));

    const [count] = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      return tx<{ n: number }[]>`select count(*)::int as n from public.tickets`;
    });
    expect(count.n).toBe(4);

    await expect(
      sql.begin(async (tx) => {
        await tx.unsafe("set local role anon");
        return tx`select count(*) from public.tickets`;
      }),
    ).rejects.toThrow(/permission denied/);

    const [material] = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      return tx<{ result: Record<string, unknown> }[]>`
        select public.ticket_verify_material(${first.tickets[0]!.token}) as result
      `;
    });
    expect(material.result.public_key).toBeTruthy();
    expect(material.result.private_ciphertext).toBeUndefined();

    const [emails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where template_id = 'ticket_confirmation' and channel = 'email'
    `;
    expect(emails.n).toBe(1);

    const claims = await Promise.all(
      ["worker-one-aaaa", "worker-two-bbbb"].map((owner) =>
        sql.begin(async (tx) => {
          await tx.unsafe("set local role service_role");
          const rows = await tx<{ result: unknown[] }[]>`
            select public.claim_email_outbox(20, ${owner}) as result
          `;
          return Array.isArray(rows[0]?.result) ? rows[0].result.length : 0;
        }),
      ),
    );
    expect(claims.reduce((sum, count) => sum + count, 0)).toBe(1);

    const [nudged] = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      return tx<{ n: number }[]>`select public.queue_day_of_nudges() as n`;
    });
    const [again] = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      return tx<{ n: number }[]>`select public.queue_day_of_nudges() as n`;
    });
    expect(nudged.n).toBeGreaterThan(0);
    expect(again.n).toBe(0);

    const [recovery] = await sql<{ ok: boolean }[]>`
      select has_table_privilege('service_role', 'public.ticket_recovery_codes', 'insert') as ok
    `;
    const [hidden] = await sql<{ ok: boolean }[]>`
      select has_table_privilege('anon', 'public.ticket_recovery_codes', 'select') as ok
    `;
    expect(recovery.ok).toBe(true);
    expect(hidden.ok).toBe(false);
  }, 60_000);

  it("refuses a free-claim replay when the phone differs", async () => {
    await sql`
      insert into auth.users (id, email)
      values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'example-organiser-b@example.test')
    `;
    const [profile] = await sql<{ id: string }[]>`
      select id from public.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2'
    `;
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values ('55555555-5555-5555-5555-555555555555', ${profile.id}, 'example-b', 'Example B')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, starts_at, venue_name, fixed_qr)
      values (
        '77777777-7777-7777-7777-777777777777',
        '55555555-5555-5555-5555-555555555555',
        'Example Free Night',
        'example-free-live',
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
      values ('13131313-1313-1313-1313-131313131313', '77777777-7777-7777-7777-777777777777', 'Free entry', 0, 100, 1)
    `;
    const key = "free-live-same-key1";
    const [first] = await sql<{ free_claim: { ok: boolean; order_id?: string; replay?: boolean } }[]>`
      select public.free_claim(
        '77777777-7777-7777-7777-777777777777'::uuid,
        '13131313-1313-1313-1313-131313131313'::uuid,
        1,
        'Kojo Boateng',
        '+233241110001',
        ${key}
      ) as free_claim
    `;
    expect(first.free_claim.ok).toBe(true);
    const [second] = await sql<{ free_claim: { ok: boolean; error?: string; order_id?: string } }[]>`
      select public.free_claim(
        '77777777-7777-7777-7777-777777777777'::uuid,
        '13131313-1313-1313-1313-131313131313'::uuid,
        1,
        'Ama Mensah',
        '+233241110002',
        ${key}
      ) as free_claim
    `;
    expect(second.free_claim.ok).toBe(false);
    expect(second.free_claim.error).toBe("idempotency_conflict");
    expect(second.free_claim.order_id).toBeUndefined();
    const [same] = await sql<{ free_claim: { ok: boolean; replay?: boolean; order_id?: string } }[]>`
      select public.free_claim(
        '77777777-7777-7777-7777-777777777777'::uuid,
        '13131313-1313-1313-1313-131313131313'::uuid,
        1,
        'Kojo Boateng',
        '+233241110001',
        ${key}
      ) as free_claim
    `;
    expect(same.free_claim.ok).toBe(true);
    expect(same.free_claim.replay).toBe(true);
    expect(same.free_claim.order_id).toBe(first.free_claim.order_id);
  });

  it("keeps ticket ciphertext off a future select grant", async () => {
    const [policy] = await sql<{ n: number }[]>`
      select count(*)::int as n from pg_policies
      where schemaname = 'public' and tablename = 'tickets' and policyname = 'tickets_select_buyer'
    `;
    expect(policy.n).toBe(0);
    const [cols] = await sql<{ n: number }[]>`
      select count(*)::int as n from information_schema.columns
      where table_schema = 'public' and table_name = 'tickets'
        and column_name in ('private_key_ciphertext', 'backup_ciphertext')
    `;
    expect(cols.n).toBe(0);
    await sql`grant select on public.ticket_secrets to authenticated`;
    const rows = await sql.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      return tx<{ private_key_ciphertext: string }[]>`select private_key_ciphertext from public.ticket_secrets`;
    });
    expect(rows).toEqual([]);
  });

  it("returns the existing order when two free claims with one key race", async () => {
    await sql`
      insert into auth.users (id, email)
      values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'example-organiser-c@example.test')
    `;
    const [profile] = await sql<{ id: string }[]>`
      select id from public.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3'
    `;
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values ('56565656-5656-5656-5656-565656565656', ${profile.id}, 'example-c', 'Example C')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, starts_at, venue_name, fixed_qr)
      values (
        '78787878-7878-7878-7878-787878787878',
        '56565656-5656-5656-5656-565656565656',
        'Example Race Night',
        'example-race-live',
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
      values ('14141414-1414-1414-1414-141414141414', '78787878-7878-7878-7878-787878787878', 'Free entry', 0, 100, 1)
    `;

    const race = async (key: string, phones: [string, string]) => {
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let locked!: () => void;
      const acquired = new Promise<void>((resolve) => {
        locked = resolve;
      });
      const holding = sql.begin(async (tx) => {
        await tx`select id from public.organizers where id = '56565656-5656-5656-5656-565656565656'::uuid for update`;
        locked();
        await gate;
      });
      await acquired;
      const pending = Promise.allSettled(
        phones.map(
          (phone) => sql<{ free_claim: { ok: boolean; replay?: boolean; order_id?: string; error?: string } }[]>`
            select public.free_claim(
              '78787878-7878-7878-7878-787878787878'::uuid,
              '14141414-1414-1414-1414-141414141414'::uuid,
              1,
              'Efua Mensah',
              ${phone},
              ${key}
            ) as free_claim
          `,
        ),
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      release();
      const settled = await pending;
      await holding;
      return settled.map((item) => (item.status === "fulfilled" ? item.value[0]?.free_claim : { ok: false, error: String(item.reason) }));
    };

    const same = await race("free-live-race-same1", ["+233241110011", "+233241110011"]);
    expect(same.every((row) => row.ok), JSON.stringify(same)).toBe(true);
    expect(same[0]?.order_id).toBe(same[1]?.order_id);
    expect(same.filter((row) => row.replay).length).toBe(1);
    const [sameOrders] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.orders where idempotency_key = 'free-live-race-same1'
    `;
    expect(sameOrders.n).toBe(1);

    const different = await race("free-live-race-diff1", ["+233241110021", "+233241110022"]);
    const winner = different.find((row) => row.ok);
    const loser = different.find((row) => !row.ok);
    expect(winner?.order_id).toBeTruthy();
    expect(loser?.error).toBe("idempotency_conflict");
    expect(loser?.order_id).toBeUndefined();
    const [diffOrders] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.orders where idempotency_key = 'free-live-race-diff1'
    `;
    expect(diffOrders.n).toBe(1);
  });
});
