import { createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { resetRateLimits } from "@/lib/rate-limit/memory";
import { resetWhatsappSessions } from "@/lib/whatsapp/session";

/**
 * Service-role stand-in for the local Postgres. supabase-js cannot talk to this
 * database (there is no PostgREST). Every call runs as service_role, so a missing
 * grant fails the same way it would in production.
 */
const holder = vi.hoisted(() => ({ sql: null as postgres.Sql | null }));

const RPC_ARGS: Record<string, Array<[string, string]>> = {
  whatsapp_catalogue: [],
  create_hold: [
    ["p_event_id", "uuid"],
    ["p_tier_id", "uuid"],
    ["p_quantity", "int"],
    ["p_idempotency_key", "text"],
  ],
  create_payment_attempt: [
    ["p_order_id", "uuid"],
    ["p_idempotency_key", "text"],
    ["p_channel", "text"],
    ["p_network", "text"],
    ["p_buyer_name", "text"],
    ["p_buyer_phone", "text"],
    ["p_buyer_email", "text"],
  ],
  save_payment_authorization: [
    ["p_reference", "text"],
    ["p_url", "text"],
  ],
  expire_checkout_holds: [],
  sweep_expired_outbox_leases: [],
  list_pending_payment_refs: [],
  claim_whatsapp_session: [
    ["p_phone", "text"],
    ["p_owner", "text"],
  ],
  save_whatsapp_session: [
    ["p_phone", "text"],
    ["p_state", "jsonb"],
    ["p_version", "int"],
    ["p_owner", "text"],
  ],
  enqueue_whatsapp_replies: [
    ["p_inbound_id", "text"],
    ["p_to", "text"],
    ["p_messages", "jsonb"],
  ],
  claim_whatsapp_outbox: [
    ["p_limit", "int"],
    ["p_owner", "text"],
  ],
  finish_whatsapp_outbox: [
    ["p_id", "uuid"],
    ["p_ok", "boolean"],
    ["p_owner", "text"],
    ["p_error", "text"],
  ],
  queue_whatsapp_hold_warnings: [["p_now", "timestamptz"]],
  note_whatsapp_rate_limit: [["p_phone", "text"]],
  release_whatsapp_inbox: [["p_message_id", "text"]],
  queue_day_of_nudges: [],
};

const TABLES = new Set([
  "whatsapp_sessions",
  "inbox_events",
  "outbox_messages",
  "rate_limits",
  "payments",
  "worker_heartbeats",
]);

function pgError(err: unknown): { code: string; message: string } {
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "error";
  return { code, message: err instanceof Error ? err.message : "db" };
}

function quoteIdent(name: string): string {
  if (!/^[a-z_]+$/.test(name)) throw new Error(`bad identifier ${name}`);
  return `"${name}"`;
}

function valueCast(key: string): string {
  if (key === "state" || key === "payload" || key === "metadata") return "::jsonb";
  if (key === "id" || key === "order_id") return "::uuid";
  if (key === "window_start") return "::timestamptz";
  return "";
}

class PgQuery implements PromiseLike<{ data: unknown; error: { code: string; message: string } | null }> {
  private action: "select" | "insert" | "update" | "upsert" = "select";
  private columns = "*";
  private returning: string | null = null;
  private row: Record<string, unknown> | null = null;
  private filters: Array<{ column: string; value: unknown }> = [];
  private maxRows: number | null = null;
  private conflict: string | null = null;
  private one: "maybe" | "single" | null = null;

  constructor(
    private sql: postgres.Sql,
    private table: string,
  ) {}

  select(columns = "*") {
    if (this.action === "select") this.columns = columns;
    else this.returning = columns;
    return this;
  }

  insert(row: Record<string, unknown>) {
    this.action = "insert";
    this.row = row;
    return this;
  }

  upsert(row: Record<string, unknown>, options?: { onConflict?: string }) {
    this.action = "upsert";
    this.row = row;
    this.conflict = options?.onConflict ?? null;
    return this;
  }

  update(row: Record<string, unknown>) {
    this.action = "update";
    this.row = row;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, value });
    return this;
  }

  filter(column: string, _op: string, value: unknown) {
    this.filters.push({ column, value });
    return this;
  }

  order(column: string) {
    quoteIdent(column);
    return this;
  }

  limit(count: number) {
    this.maxRows = count;
    return this;
  }

  maybeSingle() {
    this.one = "maybe";
    return this.execute();
  }

  single() {
    this.one = "single";
    return this.execute();
  }

  then<TResult1 = { data: unknown; error: { code: string; message: string } | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: { code: string; message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<{ data: unknown; error: { code: string; message: string } | null }> {
    if (!TABLES.has(this.table)) return { data: null, error: { code: "42P01", message: this.table } };
    try {
      const rows = await this.sql.begin(async (tx) => {
        await tx.unsafe("set local role service_role");
        return tx.unsafe(this.sqlText(), this.params() as never[]);
      });
      if (this.action !== "select" && !this.returning && this.one === null) return { data: null, error: null };
      if (this.one === "maybe") {
        if (rows.length > 1) return { data: null, error: { code: "PGRST116", message: "multiple" } };
        return { data: rows[0] ?? null, error: null };
      }
      if (this.one === "single") {
        if (rows.length !== 1) return { data: null, error: { code: "PGRST116", message: "not one" } };
        return { data: rows[0], error: null };
      }
      return { data: rows, error: null };
    } catch (err) {
      return { data: null, error: pgError(err) };
    }
  }

  private params(): unknown[] {
    const values: unknown[] = [];
    if (this.row) values.push(...Object.values(this.row));
    values.push(...this.filters.map((filter) => filter.value));
    return values;
  }

  private sqlText(): string {
    const table = `public.${quoteIdent(this.table)}`;
    if (this.action === "insert" || this.action === "upsert") {
      const keys = Object.keys(this.row ?? {});
      const cols = keys.map((key) => quoteIdent(key)).join(", ");
      const placeholders = keys.map((key, index) => this.placeholder(key, index)).join(", ");
      let text = `insert into ${table} (${cols}) values (${placeholders})`;
      if (this.action === "upsert") {
        const conflict = (this.conflict ?? this.defaultConflict()).split(",").map((part) => quoteIdent(part.trim())).join(", ");
        const updates = keys
          .filter((key) => !conflict.includes(quoteIdent(key)))
          .map((key) => `${quoteIdent(key)} = excluded.${quoteIdent(key)}`)
          .join(", ");
        text += ` on conflict (${conflict}) do update set ${updates || `${quoteIdent(keys[0])} = excluded.${quoteIdent(keys[0])}`}`;
      }
      if (this.returning) text += ` returning ${this.returning === "*" ? "*" : this.columnList(this.returning)}`;
      return text;
    }
    if (this.action === "update") {
      const keys = Object.keys(this.row ?? {});
      const sets = keys.map((key, index) => `${quoteIdent(key)} = ${this.placeholder(key, index)}`).join(", ");
      return `update ${table} set ${sets}${this.where(keys.length)}`;
    }
    const list = this.columns === "*" ? "*" : this.columnList(this.columns);
    const limit = this.maxRows === null ? "" : ` limit ${Number(this.maxRows)}`;
    return `select ${list} from ${table}${this.where(0)}${limit}`;
  }

  private columnList(columns: string): string {
    return columns.split(",").map((column) => quoteIdent(column.trim())).join(", ");
  }

  private placeholder(key: string, index: number): string {
    return `$${index + 1}${valueCast(key)}`;
  }

  private where(offset: number): string {
    if (this.filters.length === 0) return "";
    const parts = this.filters.map((filter, index) => {
      const slot = `$${offset + index + 1}`;
      if (filter.column === "state->>reference") return `state->>'reference' = ${slot}`;
      const cast = valueCast(filter.column);
      return `${quoteIdent(filter.column)} = ${slot}${cast}`;
    });
    return ` where ${parts.join(" and ")}`;
  }

  private defaultConflict(): string {
    if (this.table === "rate_limits") return "key,action,window_start";
    return "phone";
  }
}

class PgService {
  constructor(private sql: postgres.Sql) {}

  from(table: string) {
    return new PgQuery(this.sql, table);
  }

  async rpc(fn: string, args: Record<string, unknown> = {}) {
    const spec = RPC_ARGS[fn];
    if (!spec) return { data: null, error: { code: "42883", message: fn } };
    const values = spec.map(([name]) => (args[name] === undefined ? null : args[name]));
    const casts = spec.map(([, type], index) => `$${index + 1}::${type}`).join(", ");
    const call = fn === "list_pending_payment_refs"
      ? `select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) as result from public.${fn}() t`
      : `select public.${fn}(${casts}) as result`;
    try {
      const rows = await this.sql.begin(async (tx) => {
        await tx.unsafe("set local role service_role");
        return tx.unsafe(call, (fn === "list_pending_payment_refs" ? [] : values) as never[]);
      });
      return { data: rows[0]?.result ?? null, error: null };
    } catch (err) {
      return { data: null, error: pgError(err) };
    }
  }
}

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => (holder.sql ? new PgService(holder.sql) : null),
}));

const secret = "whsec_live_test_only";
const databaseName = "myticket_whatsapp";
const adminUrl = "postgresql://postgres@127.0.0.1:5432/postgres";
const databaseUrl = `postgresql://postgres@127.0.0.1:5432/${databaseName}`;
const eventId = "66666666-6666-6666-6666-666666666661";
const tierId = "12121212-1212-1212-1212-121212121221";
const orgId = "44444444-4444-4444-4444-444444444441";

let graphDelayMs = 0;
const sends: Array<{ url: string; body: Record<string, unknown> }> = [];

function sentText(): string {
  return sends.map((item) => JSON.stringify(item.body)).join("\n");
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
  const files = readdirSync(dir).filter((name) => name.endsWith(".sql")).sort();
  for (const name of files) {
    await sql.unsafe(preprocess(name, readFileSync(path.join(dir, name), "utf8")));
  }
}

async function reachable(): Promise<boolean> {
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

function signed(body: string) {
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  return new Request("http://127.0.0.1/api/whatsapp/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${signature}` },
    body,
  });
}

function payload(phone: string, id: string, text: string) {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value: { messages: [{ from: phone, id, type: "text", text: { body: text }, timestamp: "1710000000" }] } }] }],
  });
}

async function sessionAsService(phone: string): Promise<Record<string, unknown> | null> {
  if (!holder.sql) return null;
  try {
    return await holder.sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      const rows = await tx<{ state: Record<string, unknown> }[]>`
        select state from public.whatsapp_sessions where phone = ${phone}
      `;
      return rows[0]?.state ?? null;
    });
  } catch {
    return null;
  }
}

describe.skipIf(!ready)("whatsapp live database", () => {
  let post: (phone: string, id: string, text: string) => Promise<{ status: number; body: unknown }>;
  let deliver: () => Promise<void>;
  let minute: (request: Request) => Promise<Response>;

  beforeAll(async () => {
    const sql = postgres(databaseUrl, { max: 8, connect_timeout: 5, onnotice: () => undefined });
    holder.sql = sql;
    await resetAndMigrate(sql);
    await sql`
      insert into auth.users (id, email)
      values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'live-organiser@example.test')
    `;
    const [profile] = await sql<{ profile_id: string }[]>`
      select id as profile_id from public.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2'
    `;
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values (${orgId}, ${profile.profile_id}, 'live-collective', 'Live Collective')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, visibility, is_example, whatsapp_sales)
      values (${eventId}, ${orgId}, 'Live Night', 'live-night', 'published', 'public', false, true)
    `;
    await sql`
      insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity, admits_count)
      values (${tierId}, ${eventId}, 'General', 10000, 30, 1)
    `;
    const route = await import("@/app/api/whatsapp/webhook/route");
    const worker = await import("@/app/api/internal/minute-worker/route");
    const delivery = await import("@/lib/whatsapp/deliver");
    post = async (phone, id, text) => {
      const response = await route.POST(signed(payload(phone, id, text)));
      return { status: response.status, body: await response.json().catch(() => null) };
    };
    minute = (request) => worker.POST(request);
    deliver = () => delivery.deliverWhatsappOutbox();
  }, 120_000);

  afterAll(async () => {
    await holder.sql?.end({ timeout: 2 }).catch(() => undefined);
    holder.sql = null;
  });

  beforeEach(() => {
    graphDelayMs = 0;
    sends.length = 0;
    resetRateLimits();
    resetWhatsappSessions();
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("MYTICKET_WHATSAPP_APP_SECRET", secret);
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "test-token");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "109876543210");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    vi.stubEnv("MYTICKET_WHATSAPP_TEST_ALLOWLIST", "");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS", "");
    vi.stubEnv("MYTICKET_WHATSAPP_CHARGE_EMAIL", "whatsapp-buyer@example.com");
    vi.stubEnv("CRON_SECRET", "cron-test-secret");
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("graph.facebook.com")) {
        sends.push({ url, body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> });
        if (graphDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, graphDelayMs));
        return new Response("{}", { status: 200 });
      }
      if (url.includes("api.paystack.co/charge")) return new Response("{}", { status: 200 });
      if (url.includes("api.paystack.co/transaction/initialize")) {
        return new Response(JSON.stringify({ data: { authorization_url: "https://checkout.paystack.com/testlive" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    });
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    if (!holder.sql) return;
    await holder.sql`delete from public.payments`;
    await holder.sql`delete from public.order_items`;
    await holder.sql`delete from public.orders`;
    await holder.sql`delete from public.ticket_holds`;
    await holder.sql`delete from public.outbox_messages`;
    await holder.sql`delete from public.inbox_events`;
    await holder.sql`delete from public.whatsapp_sessions`;
    await holder.sql`delete from public.rate_limits`;
  });

  it("sends the whole buy conversation, keeps the session, and does not send a replay twice", async () => {
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_example");
    const phone = "233244001111";
    const opened = await post(phone, "wamid.live.buy.code.0001", "live-night");
    expect(opened.status).toBe(200);
    expect(sentText()).toMatch(/Reply YES/);
    const afterOpen = sends.length;
    const replay = await post(phone, "wamid.live.buy.code.0001", "live-night");
    expect(replay.status).toBe(200);
    expect(sends.length).toBe(afterOpen);

    resetWhatsappSessions();
    const yes = await post(phone, "wamid.live.buy.yes.0001", "YES");
    expect(yes.status).toBe(200);
    expect((await sessionAsService(phone))?.step).toBe("tier");
    expect(sentText()).toMatch(/109\.64/);

    expect((await post(phone, "wamid.live.buy.tier.0001", `tier:${tierId}`)).status).toBe(200);
    expect((await post(phone, "wamid.live.buy.qty.0001", "qty:1")).status).toBe(200);
    expect(sentText()).toMatch(/all in/i);
    const named = await post(phone, "wamid.live.buy.name.0001", "Ama Mensah");
    expect(named.status).toBe(200);
    expect(sentText()).toMatch(/held for 10 minutes/i);
    expect(sentText()).toMatch(/"type":"button"/);

    expect((await post(phone, "wamid.live.buy.pay.0001", "PAY")).status).toBe(200);
    expect((await post(phone, "wamid.live.buy.mtn.0001", "MTN")).status).toBe(200);
    expect((await post(phone, "wamid.live.buy.link.0001", "LINK")).status).toBe(200);
    expect(sentText()).toContain("checkout.paystack.com");
  }, 30_000);

  it("lets the buyer buy again after the hold expires", async () => {
    const phone = "233244001112";
    const steps: Array<[string, string]> = [
      ["wamid.live.again.code.0001", "live-night"],
      ["wamid.live.again.yes.0001", "YES"],
      ["wamid.live.again.tier.0001", `tier:${tierId}`],
      ["wamid.live.again.qty.0001", "qty:1"],
      ["wamid.live.again.name.0001", "Ama Mensah"],
    ];
    for (const [id, text] of steps) {
      const response = await post(phone, id, text);
      expect(response.status).toBe(200);
    }
    await holder.sql!`
      update public.ticket_holds
         set expires_at = now() - interval '2 minutes', status = 'expired'
       where idempotency_key is not null
    `;
    await holder.sql!`
      update public.whatsapp_sessions
         set state = jsonb_set(state, '{step}', '"name"')
       where phone = ${phone}
    `;
    resetWhatsappSessions();
    const again = await post(phone, "wamid.live.again.name.0002", "Ama Mensah");
    expect(again.status).toBe(200);
    const [live] = await holder.sql!<{ n: number }[]>`
      select count(*)::int as n from public.ticket_holds
       where status = 'active' and expires_at > now()
    `;
    expect(live.n).toBeGreaterThan(0);
    expect(sentText()).toMatch(/held for 10 minutes/i);
    const [key] = await holder.sql!<{ idempotency_key: string }[]>`
      select idempotency_key from public.ticket_holds
       where status = 'active' and expires_at > now()
       order by created_at desc
       limit 1
    `;
    expect(key.idempotency_key).toContain("wamid.live.again.name.0002");
  }, 30_000);

  it("applies two concurrent messages for one phone in order", async () => {
    const phone = "233244001113";
    const [first, second] = await Promise.all([
      post(phone, "wamid.live.race.code.0001", "live-night"),
      post(phone, "wamid.live.race.yes.0001", "YES"),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect((await sessionAsService(phone))?.step).toBe("tier");
  }, 30_000);

  it("delivers one outbox row once when two workers overlap", async () => {
    graphDelayMs = 150;
    await holder.sql!`
      insert into public.outbox_messages (channel, template_id, payload, status)
      values (
        'whatsapp',
        'wa_review',
        ${holder.sql!.json({ to: "233244001114", body: "hello once", message: { text: "hello once", template: "wa_review" } })},
        'pending'
      )
    `;
    await Promise.all([deliver(), deliver()]);
    const matching = sends.filter((item) => JSON.stringify(item.body).includes("hello once"));
    expect(matching).toHaveLength(1);
  }, 30_000);

  it("sends the hold-ending warning once from a separate worker run", async () => {
    const phone = "233244001115";
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    await holder.sql!`
      insert into public.whatsapp_sessions (phone, state)
      values (
        ${phone},
        ${holder.sql!.json({
          phone,
          optedIn: true,
          stopped: false,
          step: "review",
          expiresAt,
          holdWarned: false,
        })}
      )
    `;
    const call = () =>
      minute(
        new Request("http://127.0.0.1/api/internal/minute-worker", {
          method: "POST",
          headers: { authorization: "Bearer cron-test-secret" },
        }),
      );
    const first = await call();
    const second = await call();
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const [rows] = await holder.sql!<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages where template_id = 'wa_hold_ending'
    `;
    expect(rows.n).toBe(1);
    expect(sends.filter((item) => /2 minutes/i.test(JSON.stringify(item.body)))).toHaveLength(1);
  }, 30_000);

  it("returns 413 for an oversized body before treating it as a message", async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(1000));
        controller.close();
      },
    });
    const declared = await postRaw(
      new Request("http://127.0.0.1/api/whatsapp/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "content-length": "9000000" },
        body: stream,
        duplex: "half",
      } as RequestInit),
    );
    expect(declared.status).toBe(413);

    const huge = "x".repeat(70_000);
    const streamed = await postRaw(
      new Request("http://127.0.0.1/api/whatsapp/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: huge,
      }),
    );
    expect(streamed.status).toBe(413);
    const [inbox] = await holder.sql!<{ n: number }[]>`select count(*)::int as n from public.inbox_events`;
    expect(inbox.n).toBe(0);
  });
});

async function postRaw(request: Request): Promise<Response> {
  const route = await import("@/app/api/whatsapp/webhook/route");
  return route.POST(request);
}
