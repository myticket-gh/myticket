import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/postgres";
const ORG = "44444444-4444-4444-4444-444444444444";
const USER = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const EVENT = "77777777-7777-7777-7777-777777777777";
const TIER = "12121212-1212-1212-1212-121212121212";
const OWNER = "worker-016a-mail";

type Paid = { order_id: string; payment_id: string; ticket_pesewas: number };
type Outbox = {
  id: string;
  channel: string;
  template_id: string;
  status: string;
  tries: number;
  lease_owner: string | null;
  last_error: string | null;
  dedupe_key: string | null;
  payload: unknown;
  wait_secs: number | null;
};
type ClaimRow = { id?: string; template_id?: string; payload?: { text?: string; to?: string; subject?: string } };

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

async function seedPaid(sql: postgres.Sql, holdKey: string, payKey: string): Promise<Paid> {
  await sql`insert into auth.users (id, email) values (${USER}::uuid, 'owner@example.test')`;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas)
    select ${ORG}::uuid, id, 'example-a', 'Example Collective A', 3000000
    from public.profiles where user_id = ${USER}::uuid
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    select ${ORG}::uuid, id, 'owner' from public.profiles where user_id = ${USER}::uuid
  `;
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, ends_at)
    values (${EVENT}::uuid, ${ORG}::uuid, 'Example Night', ${holdKey}, 'published', 'public', true, now() + interval '7 days')
  `;
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values (${TIER}::uuid, ${EVENT}::uuid, 'General', 1000, 20)
  `;
  const [held] = await sql<{ create_hold: { order_id?: string } }[]>`
    select public.create_hold(${EVENT}::uuid, ${TIER}::uuid, 1, ${holdKey}) as create_hold
  `;
  if (!held.create_hold.order_id) throw new Error("hold failed");
  const [attempt] = await sql<{ create_payment_attempt: { reference?: string; amount_pesewas?: number } }[]>`
    select public.create_payment_attempt(
      ${held.create_hold.order_id}::uuid, ${payKey}, 'card', null,
      'Ama Mensah', '+233241234567', 'ama@example.test'
    ) as create_payment_attempt
  `;
  if (!attempt.create_payment_attempt.reference || !attempt.create_payment_attempt.amount_pesewas) {
    throw new Error("payment attempt failed");
  }
  await sql`
    select public.mark_order_paid(
      ${attempt.create_payment_attempt.reference},
      ${attempt.create_payment_attempt.amount_pesewas},
      'GHS'
    )
  `;
  const [paid] = await sql<Paid[]>`
    select o.id as order_id, p.id as payment_id, o.ticket_pesewas
    from public.orders o
    join public.payments p on p.order_id = o.id
    where p.reference = ${attempt.create_payment_attempt.reference}
  `;
  await sql`update public.profiles set is_platform_owner = true where user_id = ${USER}::uuid`;
  await sql.unsafe(`select set_config('request.jwt.claim.sub', '${USER}', true)`);
  await sql.unsafe(`select set_config('request.jwt.claims', '{"aal":"aal2","sub":"${USER}"}', true)`);
  return paid;
}

async function jsonbCall(sql: postgres.Sql, query: string, params: unknown[] = []): Promise<Record<string, unknown>> {
  try {
    const rows = await sql.unsafe(query, params as never[]);
    const value = rows[0] ? Object.values(rows[0] as Record<string, unknown>)[0] : null;
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
    return { ok: false, error: "empty" };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "missing" };
  }
}

async function queueRefund(sql: postgres.Sql, paid: Paid, reason: string): Promise<string> {
  const [refund] = await sql<{ id: string }[]>`
    insert into public.refunds (
      order_id, payment_id, amount_pesewas, includes_fees, reason, status, provider_status, last_error
    ) values (
      ${paid.order_id}::uuid, ${paid.payment_id}::uuid, ${paid.ticket_pesewas}, false,
      ${reason}, 'needs_attention', 'failed', 'provider_refund_failed'
    )
    returning id
  `;
  const queued = await jsonbCall(sql, `select public.admin_queue_refund_details_link($1::uuid, $2::text) as result`, [
    refund.id,
    "Paystack needs a new wallet",
  ]);
  expect(queued).toMatchObject({ ok: true, already: false });
  return refund.id;
}

async function claim(sql: postgres.Sql, channel: string, limit = 5, owner = OWNER): Promise<ClaimRow[]> {
  const [row] = await sql<{ result: ClaimRow[] }[]>`
    select public.claim_refund_details_outbox(${channel}::text, ${limit}::int, ${owner}::text) as result
  `;
  return Array.isArray(row.result) ? row.result : [];
}

async function outbox(sql: postgres.Sql): Promise<Outbox[]> {
  return sql<Outbox[]>`
    select id::text, channel, template_id, status, tries, lease_owner, last_error, dedupe_key, payload,
      extract(epoch from (next_try_at - now()))::int as wait_secs
    from public.outbox_messages
    where template_id like 'refund_details%'
    order by channel, dedupe_key
  `;
}

function scrubbed(payload: unknown): boolean {
  return JSON.stringify(payload) === JSON.stringify({ text: "link removed" });
}

function stillHasLink(payload: unknown): boolean {
  return /refund-details\/[0-9a-f]{32}/.test(JSON.stringify(payload));
}

type SenderModule = {
  deliverRefundDetailsNotices: (
    client: {
      rpc: (
        fn: string,
        args?: Record<string, unknown>,
      ) => Promise<{ data?: unknown; error?: { message?: string } | null }>;
    },
    fetchImpl?: typeof fetch,
  ) => Promise<void>;
};

async function loadSender(): Promise<SenderModule | null> {
  try {
    return await import("@/lib/refund-details/deliver");
  } catch {
    return null;
  }
}

function dbClient(sql: postgres.Sql, calls: string[]) {
  return {
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      calls.push(`${fn}:${String(args?.p_channel ?? "")}`);
      if (fn === "claim_refund_details_outbox") {
        const [row] = await sql<{ result: unknown }[]>`
          select public.claim_refund_details_outbox(
            ${String(args?.p_channel)}::text,
            ${Number(args?.p_limit)}::int,
            ${String(args?.p_owner)}::text
          ) as result
        `;
        return { data: row.result, error: null };
      }
      if (fn === "finish_refund_details_outbox") {
        await sql`
          select public.finish_refund_details_outbox(
            ${String(args?.p_id)}::uuid,
            ${Boolean(args?.p_ok)}::boolean,
            ${String(args?.p_owner)}::text,
            ${args?.p_error == null ? null : String(args.p_error)}::text
          )
        `;
        return { data: null, error: null };
      }
      throw new Error("unexpected rpc");
    },
  };
}

async function wipeSeed(sql: postgres.Sql) {
  await sql.unsafe(`
    delete from public.refund_detail_submissions;
    delete from public.refund_detail_links;
    delete from public.outbox_messages;
    delete from public.audit_log;
    delete from public.ledger_entries;
    delete from public.ledger_journals;
    delete from public.ledger_accounts;
    delete from public.refund_items;
    delete from public.refunds;
    delete from public.tickets;
    delete from public.ticket_holds;
    delete from public.payments;
    delete from public.order_items;
    delete from public.orders;
    delete from public.ticket_tiers;
    delete from public.events;
    delete from public.organizer_members;
    delete from public.organizers;
    delete from public.profiles;
    delete from auth.users;
  `);
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("016a refund details sender", () => {
      it("requires a reachable local DATABASE_URL", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("016a refund details sender", fn);
}

suite(() => {
  let sql: postgres.Sql;

  beforeAll(async () => {
    sql = postgres(databaseUrl!, { max: 1 });
    await resetAndMigrate(sql);
  }, 120_000);

  afterAll(async () => {
    await sql.end({ timeout: 1 }).catch(() => undefined);
  });

  it("does not replace the generic claim or finish functions in a later migration", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const later = readdirSync(dir).filter((name) => name.endsWith(".sql") && name > "20251204190000_refund_details_link_balance.sql");
    for (const name of later) {
      const source = readFileSync(path.join(dir, name), "utf8");
      expect(source).not.toMatch(/function private\.claim_email_outbox/);
      expect(source).not.toMatch(/function private\.claim_whatsapp_outbox/);
      expect(source).not.toMatch(/function private\.finish_email_outbox/);
      expect(source).not.toMatch(/function private\.finish_whatsapp_outbox/);
    }
  });

  it("leases only live refund-details rows for the asked channel, at most five", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-lease", "016a-pay-lease");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      for (let index = 0; index < 6; index += 1) {
        await queueRefund(sql, paid, `wallet-${index}`);
      }
      await sql`
        insert into public.outbox_messages (channel, template_id, payload, status, dedupe_key, created_at)
        values
          ('email', 'ticket_confirmation', '{"to":"buyer@example.test","subject":"Ticket","text":"open"}'::jsonb, 'pending', '016a-ticket', now() - interval '1 minute'),
          ('email', 'limit_decision', '{"to":"buyer@example.test","subject":"Limit","text":"open"}'::jsonb, 'pending', '016a-limit', now() - interval '1 minute'),
          ('whatsapp', 'event_cancelled_whatsapp', '{"to":"233200000000","body":"open"}'::jsonb, 'pending', '016a-cancel', now() - interval '1 minute')
      `;
      const [emailId] = await sql<{ id: string }[]>`
        select id::text from public.outbox_messages
        where template_id = 'refund_details_link'
        order by created_at desc
        limit 1
      `;
      await sql`
        update public.outbox_messages
        set next_try_at = now() + interval '1 hour'
        where id = ${emailId.id}::uuid
      `;
      const tooShort = await claim(sql, "email", 5, "short");
      expect(tooShort).toEqual([]);
      const email = await claim(sql, "email", 100, OWNER);
      expect(email.length).toBe(5);
      expect(email.every((row) => row.template_id === "refund_details_link")).toBe(true);
      expect(email.every((row) => stillHasLink(row.payload))).toBe(true);
      const whatsapp = await claim(sql, "whatsapp", 5, OWNER);
      expect(whatsapp.length).toBe(5);
      expect(whatsapp.every((row) => row.template_id === "refund_details_whatsapp")).toBe(true);
      const left = await outbox(sql);
      const pendingEmail = left.filter((row) => row.channel === "email" && row.status === "pending");
      expect(pendingEmail.length).toBe(1);
      expect(pendingEmail[0]?.wait_secs).toBeGreaterThan(60);
      const others = await sql<{ template_id: string; status: string }[]>`
        select template_id, status from public.outbox_messages
        where dedupe_key in ('016a-ticket', '016a-limit', '016a-cancel')
        order by dedupe_key
      `;
      expect(others).toEqual([
        { template_id: "event_cancelled_whatsapp", status: "pending" },
        { template_id: "limit_decision", status: "pending" },
        { template_id: "ticket_confirmation", status: "pending" },
      ]);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("keeps generic email and WhatsApp claims from leasing refund-details rows", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-generic", "016a-pay-generic");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-generic");
      await sql`select public.claim_email_outbox(20, ${OWNER})`;
      await sql`select public.claim_whatsapp_outbox(20, ${OWNER})`;
      const rows = await outbox(sql);
      expect(rows.length).toBeGreaterThanOrEqual(2);
      expect(rows.every((row) => row.status === "pending" && row.lease_owner === null && row.tries === 0)).toBe(true);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("marks a consumed, revoked, expired, locked or missing link dead and scrubs the token", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-dead", "016a-pay-dead");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      const reasons = ["consumed", "revoked", "expired", "locked"];
      for (const reason of reasons) await queueRefund(sql, paid, reason);
      const links = await sql<{ id: string; reason: string }[]>`
        select l.id::text, r.reason
        from public.refund_detail_links l
        join public.refunds r on r.id = l.refund_id
      `;
      const idFor = (reason: string) => links.find((link) => link.reason === reason)?.id ?? "";
      await sql`update public.refund_detail_links set consumed_at = now() where id = ${idFor("consumed")}::uuid`;
      await sql`update public.refund_detail_links set revoked_at = now() where id = ${idFor("revoked")}::uuid`;
      await sql`update public.refund_detail_links set expires_at = now() - interval '1 minute' where id = ${idFor("expired")}::uuid`;
      await sql`update public.refund_detail_links set attempts = 5 where id = ${idFor("locked")}::uuid`;
      await sql`
        insert into public.outbox_messages (channel, template_id, payload, status, dedupe_key)
        values (
          'email', 'refund_details_link',
          '{"to":"buyer@example.test","subject":"Send a new Mobile Money number","text":"https://myticket.gh/refund-details/placeholder"}'::jsonb,
          'pending',
          'refund-details-link:' || gen_random_uuid()::text
        )
      `;
      expect(await claim(sql, "email", 5, OWNER)).toEqual([]);
      expect(await claim(sql, "whatsapp", 5, OWNER)).toEqual([]);
      const rows = await outbox(sql);
      expect(rows.length).toBe(9);
      expect(rows.every((row) => row.status === "dead" && row.last_error === "link_not_live")).toBe(true);
      expect(rows.every((row) => scrubbed(row.payload) && !stillHasLink(row.payload))).toBe(true);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("marks a bad dedupe key or an empty recipient dead as malformed, and leaves the other channel", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-bad", "016a-pay-bad");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-bad");
      await sql`
        update public.outbox_messages
        set payload = payload || '{"to":""}'::jsonb
        where template_id = 'refund_details_link'
      `;
      await sql`
        insert into public.outbox_messages (channel, template_id, payload, status, dedupe_key)
        values (
          'whatsapp', 'refund_details_whatsapp',
          '{"to":"233200000000","text":"notice"}'::jsonb,
          'pending', 'refund-details-whatsapp:not-a-uuid'
        )
      `;
      expect(await claim(sql, "email", 5, OWNER)).toEqual([]);
      const rows = await outbox(sql);
      const email = rows.find((row) => row.channel === "email");
      const whatsapp = rows.find((row) => row.channel === "whatsapp" && row.dedupe_key !== "refund-details-whatsapp:not-a-uuid");
      const broken = rows.find((row) => row.dedupe_key === "refund-details-whatsapp:not-a-uuid");
      expect(email).toMatchObject({ status: "dead", last_error: "malformed_payload" });
      expect(scrubbed(email?.payload)).toBe(true);
      expect(whatsapp).toMatchObject({ status: "pending", tries: 0, lease_owner: null });
      expect(stillHasLink(whatsapp?.payload)).toBe(true);
      expect(broken).toMatchObject({ status: "pending", tries: 0 });
      const leased = await claim(sql, "whatsapp", 5, OWNER);
      expect(leased.map((row) => row.id)).toEqual([whatsapp?.id]);
      const after = await outbox(sql);
      expect(after.find((row) => row.id === broken?.id)).toMatchObject({
        status: "dead",
        last_error: "malformed_payload",
      });
      expect(scrubbed(after.find((row) => row.id === broken?.id)?.payload)).toBe(true);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("finishes a send by scrubbing, and backs off failures until the fifth is dead", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-finish", "016a-pay-finish");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-finish");
      const leased = await claim(sql, "email", 5, OWNER);
      expect(leased).toHaveLength(1);
      const id = leased[0]?.id ?? "";
      await sql`select public.finish_refund_details_outbox(${id}::uuid, true, ${OWNER}, null)`;
      const email = (await outbox(sql)).find((row) => row.id === id);
      expect(email).toMatchObject({ status: "sent", lease_owner: null, tries: 0 });
      expect(scrubbed(email?.payload)).toBe(true);
      expect(stillHasLink(email?.payload)).toBe(false);
      await sql`select public.finish_refund_details_outbox(${id}::uuid, false, ${OWNER}, '500 resend_error')`;
      const replay = (await outbox(sql)).find((row) => row.id === id);
      expect(replay).toMatchObject({ status: "sent", tries: 0 });
      expect(scrubbed(replay?.payload)).toBe(true);

      const again = await claim(sql, "whatsapp", 5, OWNER);
      expect(again).toHaveLength(1);
      const whatsappId = again[0]?.id ?? "";
      const waits = [120, 240, 480, 960];
      for (let attempt = 0; attempt < waits.length; attempt += 1) {
        await sql`select public.finish_refund_details_outbox(${whatsappId}::uuid, false, ${OWNER}, '503 graph_error')`;
        const row = (await outbox(sql)).find((item) => item.id === whatsappId);
        expect(row).toMatchObject({ status: "pending", tries: attempt + 1, lease_owner: null, last_error: "503 graph_error" });
        expect(row?.wait_secs).toBe(waits[attempt]);
        expect(stillHasLink(row?.payload)).toBe(true);
        await sql`update public.outbox_messages set next_try_at = now() - interval '1 second' where id = ${whatsappId}::uuid`;
        const reclaimed = await claim(sql, "whatsapp", 5, OWNER);
        expect(reclaimed.map((item) => item.id)).toEqual([whatsappId]);
      }
      await sql`select public.finish_refund_details_outbox(${whatsappId}::uuid, false, ${OWNER}, '503 graph_error')`;
      const dead = (await outbox(sql)).find((item) => item.id === whatsappId);
      expect(dead).toMatchObject({ status: "dead", tries: 5, lease_owner: null, last_error: "503 graph_error" });
      expect(dead?.wait_secs).toBeNull();
      expect(scrubbed(dead?.payload)).toBe(true);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("stops on a permanent 4xx other than 408 and 429, and redacts an address or phone from last_error", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-http", "016a-pay-http");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-http");
      await queueRefund(sql, paid, "wallet-http-2");
      await queueRefund(sql, paid, "wallet-http-3");
      const first = await claim(sql, "email", 5, OWNER);
      expect(first).toHaveLength(3);
      const [bad, timeout, limited] = first;
      await sql`select public.finish_refund_details_outbox(${bad?.id ?? ""}::uuid, false, ${OWNER}, ${"400 buyer@example.test 233201234567"})`;
      await sql`select public.finish_refund_details_outbox(${timeout?.id ?? ""}::uuid, false, ${OWNER}, '408 resend_error')`;
      await sql`select public.finish_refund_details_outbox(${limited?.id ?? ""}::uuid, false, ${OWNER}, '429 resend_error')`;
      const rows = await outbox(sql);
      const byId = (id: string | undefined) => rows.find((row) => row.id === id);
      const stopped = byId(bad?.id);
      expect(stopped?.status).toBe("dead");
      expect(scrubbed(stopped?.payload)).toBe(true);
      expect(stopped?.last_error?.startsWith("400")).toBe(true);
      expect(stopped?.last_error?.includes("@")).toBe(false);
      expect(/\d{8,}/.test(stopped?.last_error ?? "")).toBe(false);
      expect(byId(timeout?.id)).toMatchObject({ status: "pending", tries: 1, last_error: "408 resend_error" });
      expect(stillHasLink(byId(timeout?.id)?.payload)).toBe(true);
      expect(byId(limited?.id)).toMatchObject({ status: "pending", tries: 1, last_error: "429 resend_error" });
      expect(stillHasLink(byId(limited?.id)?.payload)).toBe(true);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("ignores a finish from the wrong owner", async () => {
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-owner", "016a-pay-owner");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-owner");
      const leased = await claim(sql, "email", 5, OWNER);
      const id = leased[0]?.id ?? "";
      await sql`select public.finish_refund_details_outbox(${id}::uuid, true, 'someone-else-016a', null)`;
      const row = (await outbox(sql)).find((item) => item.id === id);
      expect(row).toMatchObject({ status: "leased", lease_owner: OWNER, tries: 0 });
      expect(stillHasLink(row?.payload)).toBe(true);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("leases disjoint rows when two claims overlap", async () => {
    const [fn] = await sql<{ name: string | null }[]>`
      select to_regprocedure('public.claim_refund_details_outbox(text,int,text)')::text as name
    `;
    expect(fn.name).not.toBeNull();
    if (!fn.name) return;
    let committed = false;
    try {
      await sql`begin`;
      const paid = await seedPaid(sql, "016a-hold-key-race", "016a-pay-race");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-race-1");
      await queueRefund(sql, paid, "wallet-race-2");
      await sql`commit`;
      committed = true;
      const pending = await sql<{ id: string }[]>`
        select id from public.outbox_messages
        where channel = 'email' and status = 'pending' and template_id like 'refund_details%'
        order by id
      `;
      expect(pending).toHaveLength(2);
      const left = postgres(databaseUrl!, { max: 1 });
      const right = postgres(databaseUrl!, { max: 1 });
      try {
        await left`begin`;
        await right`begin`;
        await left`select id from public.outbox_messages where id = ${pending[0]?.id ?? ""}::uuid for update`;
        await right`select id from public.outbox_messages where id = ${pending[1]?.id ?? ""}::uuid for update`;
        const [a, b] = await Promise.all([
          left`select public.claim_refund_details_outbox('email', 5, 'owner-aaaa-016a') as result`,
          right`select public.claim_refund_details_outbox('email', 5, 'owner-bbbb-016a') as result`,
        ]);
        await left`rollback`;
        await right`rollback`;
        const claimed = [a, b].map((result) =>
          Array.isArray(result[0]?.result) ? (result[0].result as ClaimRow[]) : [],
        );
        expect(claimed[0]).toHaveLength(1);
        expect(claimed[1]).toHaveLength(1);
        const ids = claimed.flat().map((row) => row.id);
        expect(ids).toHaveLength(2);
        expect(new Set(ids).size).toBe(2);
      } finally {
        await left.end({ timeout: 1 }).catch(() => undefined);
        await right.end({ timeout: 1 }).catch(() => undefined);
      }
    } finally {
      if (!committed) await sql`rollback`.catch(() => undefined);
      if (committed) await wipeSeed(sql);
    }
  }, 120_000);

  it("grants claim and finish to service_role only", async () => {
    const [priv] = await sql<{
      anon_claim: boolean;
      auth_claim: boolean;
      service_claim: boolean;
      anon_finish: boolean;
      service_finish: boolean;
      definer: boolean;
      invoker_finish: boolean;
      empty_path: boolean;
    }[]>`
      select
        has_function_privilege('anon', 'public.claim_refund_details_outbox(text,int,text)', 'execute') as anon_claim,
        has_function_privilege('authenticated', 'public.claim_refund_details_outbox(text,int,text)', 'execute') as auth_claim,
        has_function_privilege('service_role', 'public.claim_refund_details_outbox(text,int,text)', 'execute') as service_claim,
        has_function_privilege('anon', 'public.finish_refund_details_outbox(uuid,boolean,text,text)', 'execute') as anon_finish,
        has_function_privilege('service_role', 'private.finish_refund_details_outbox(uuid,boolean,text,text)', 'execute') as service_finish,
        (
          select p.prosecdef
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'private' and p.proname = 'claim_refund_details_outbox'
        ) as definer,
        (
          select not p.prosecdef
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'finish_refund_details_outbox'
        ) as invoker_finish,
        (
          select bool_and(exists (
            select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
            where cfg in ('search_path=', 'search_path=""')
          ))
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where p.proname in ('claim_refund_details_outbox', 'finish_refund_details_outbox')
            and n.nspname in ('public', 'private')
        ) as empty_path
    `;
    expect(priv.anon_claim).toBe(false);
    expect(priv.auth_claim).toBe(false);
    expect(priv.service_claim).toBe(true);
    expect(priv.anon_finish).toBe(false);
    expect(priv.service_finish).toBe(true);
    expect(priv.definer).toBe(true);
    expect(priv.invoker_finish).toBe(true);
    expect(priv.empty_path).toBe(true);
    let denied = "";
    try {
      await sql.begin(async (tx) => {
        await tx`set local role anon`;
        await tx`select public.claim_refund_details_outbox('email', 1, 'worker-016a-anon')`;
      });
    } catch (error) {
      denied = error instanceof Error ? error.message : "";
    }
    expect(denied).toMatch(/permission denied/i);
  }, 120_000);

  it("returns json nulls for a failed balance day and leaves other states alone", async () => {
    await sql`begin`;
    try {
      await seedPaid(sql, "016a-hold-key-view", "016a-pay-view");
      await sql`delete from public.paystack_balance_checks`;
      await sql`delete from public.paystack_balance_claims`;
      await sql`
        insert into public.paystack_balance_checks (
          accra_day, balance_pesewas, held_pesewas, open_refund_pesewas, ok, low, checked_at
        ) values (
          ((now() at time zone 'Africa/Accra')::date),
          null, 10, 20, false, false, now() - interval '2 minutes'
        )
      `;
      const unknown = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(unknown).toMatchObject({ state: "unknown", balance_pesewas: null, held_pesewas: 10, open_refund_pesewas: 20, low: false });
      await sql`
        insert into public.paystack_balance_checks (
          accra_day, balance_pesewas, held_pesewas, open_refund_pesewas, ok, low, checked_at
        ) values (
          ((now() at time zone 'Africa/Accra')::date),
          100, 50, 5, true, true, now() - interval '1 minute'
        )
      `;
      const low = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(low).toMatchObject({ state: "low", balance_pesewas: 100, held_pesewas: 50, open_refund_pesewas: 5, low: true });
      await sql`
        insert into public.paystack_balance_claims (accra_day, attempts, settled, capped)
        values ((now() at time zone 'Africa/Accra')::date, 3, true, true)
      `;
      const failed = await jsonbCall(sql, `select public.admin_paystack_balance_view() as result`);
      expect(failed.state).toBe("failed");
      expect(failed.balance_pesewas).toBeNull();
      expect(failed.held_pesewas).toBeNull();
      expect(failed.open_refund_pesewas).toBeNull();
      expect(failed.low).toBeNull();
    } finally {
      await sql`rollback`;
    }
  }, 120_000);

  it("does not claim or change rows when the sender switch is off", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    await sql`begin`;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-off", "016a-pay-off");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-off");
      const before = await outbox(sql);
      const calls: string[] = [];
      let fetched = 0;
      vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "false");
      vi.stubEnv("RESEND_API_KEY", "re_" + "test_example");
      vi.stubEnv("RESEND_FROM", "tickets@example.test");
      vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "EAAG" + "testtoken");
      vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "100000000000001");
      await sender.deliverRefundDetailsNotices(dbClient(sql, calls), async () => {
        fetched += 1;
        return new Response("{}", { status: 200 });
      });
      expect(calls).toEqual([]);
      expect(fetched).toBe(0);
      const after = await outbox(sql);
      expect(after.map((row) => ({ status: row.status, tries: row.tries, lease_owner: row.lease_owner, wait_secs: row.wait_secs }))).toEqual(
        before.map((row) => ({ status: row.status, tries: row.tries, lease_owner: row.lease_owner, wait_secs: row.wait_secs })),
      );
      expect(after.every((row) => row.status === "pending" && row.tries === 0 && stillHasLink(row.payload))).toBe(true);
    } finally {
      vi.unstubAllEnvs();
      await sql`rollback`;
    }
  }, 120_000);

  it("sends a live link through the mocked providers and scrubs it, without logging the token", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    await sql`begin`;
    const logs: string[] = [];
    const original = {
      log: console.log,
      error: console.error,
      warn: console.warn,
      info: console.info,
      debug: console.debug,
    };
    const spy = (...args: unknown[]) => {
      logs.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
    };
    console.log = spy;
    console.error = spy;
    console.warn = spy;
    console.info = spy;
    console.debug = spy;
    try {
      const paid = await seedPaid(sql, "016a-hold-key-send", "016a-pay-send");
      await sql`update public.outbox_messages set status = 'sent' where status = 'pending'`;
      await queueRefund(sql, paid, "wallet-send");
      const before = await outbox(sql);
      const token = JSON.stringify(before[0]?.payload).match(/refund-details\/([0-9a-f]{32})/)?.[1] ?? "";
      expect(token).toMatch(/^[0-9a-f]{32}$/);
      vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
      vi.stubEnv("RESEND_API_KEY", "re_" + "test_example");
      vi.stubEnv("RESEND_FROM", "tickets@example.test");
      vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "EAAG" + "testtoken");
      vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "100000000000001");
      const calls: string[] = [];
      const urls: string[] = [];
      await sender.deliverRefundDetailsNotices(dbClient(sql, calls), async (input) => {
        urls.push(String(input));
        return new Response(JSON.stringify({ name: token }), { status: 200 });
      });
      expect(urls.some((item) => item === "https://api.resend.com/emails")).toBe(true);
      expect(urls.some((item) => item.startsWith("https://graph.facebook.com/v21.0/"))).toBe(true);
      const sent = await outbox(sql);
      expect(sent.every((row) => row.status === "sent" && scrubbed(row.payload))).toBe(true);
      const dumped = JSON.stringify({ calls, urls, logs, errors: sent.map((row) => row.last_error) });
      expect(dumped.includes(token)).toBe(false);
      expect(dumped.includes("@")).toBe(false);
    } finally {
      console.log = original.log;
      console.error = original.error;
      console.warn = original.warn;
      console.info = original.info;
      console.debug = original.debug;
      vi.unstubAllEnvs();
      await sql`rollback`;
    }
  }, 120_000);

  it("returns an expired lease to pending and does not revive a sent row", async () => {
    await sql`begin`;
    try {
      await sql`
        insert into public.outbox_messages (channel, template_id, payload, status, lease_owner, lease_expires_at, dedupe_key)
        values
          ('email', 'refund_details_link', '{"text":"still here"}'::jsonb, 'leased', 'worker-016a-mail', now() - interval '1 minute', '016a-sweep-leased'),
          ('email', 'refund_details_link', '{"text":"link removed"}'::jsonb, 'sent', null, null, '016a-sweep-sent')
      `;
      await sql`select public.sweep_expired_outbox_leases()`;
      const rows = await sql<{ dedupe_key: string; status: string; lease_owner: string | null }[]>`
        select dedupe_key, status, lease_owner
        from public.outbox_messages
        where dedupe_key in ('016a-sweep-leased', '016a-sweep-sent')
        order by dedupe_key
      `;
      expect(rows).toEqual([
        { dedupe_key: "016a-sweep-leased", status: "pending", lease_owner: null },
        { dedupe_key: "016a-sweep-sent", status: "sent", lease_owner: null },
      ]);
    } finally {
      await sql`rollback`;
    }
  }, 120_000);
});
