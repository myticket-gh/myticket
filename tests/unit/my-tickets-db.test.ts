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
    describe("buyer my tickets", () => {
      it("requires a reachable DATABASE_URL", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("buyer my tickets", fn);
}

suite(() => {
  let sql: postgres.Sql;
  const buyer = "cccccccc-cccc-cccc-cccc-ccccccccccc1";
  const other = "cccccccc-cccc-cccc-cccc-ccccccccccc2";

  beforeAll(async () => {
    sql = postgres(databaseUrl!, { max: 1 });
    await resetAndMigrate(sql);
    await sql`
      insert into auth.users (id, email) values
        (${buyer}::uuid, 'buyer@example.test'),
        (${other}::uuid, 'other@example.test')
    `;
  }, 180_000);

  afterAll(async () => {
    await sql?.end({ timeout: 2 });
  });

  async function seed() {
    const [profile] = await sql<{ id: string }[]>`select id from public.profiles where user_id = ${buyer}::uuid`;
    const org = crypto.randomUUID();
    const event = crypto.randomUUID();
    const tier = crypto.randomUUID();
    const freeOrder = crypto.randomUUID();
    const paidOrder = crypto.randomUUID();
    const freeTicket = crypto.randomUUID();
    await sql`update public.profiles set phone = '+233201110142' where id = ${profile.id}::uuid`;
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values (${org}::uuid, ${profile.id}::uuid, ${`org-${org.slice(0, 8)}`}, 'Laugh Out Loud Ltd')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, starts_at, ends_at, venue_name)
      values (
        ${event}::uuid, ${org}::uuid, 'Carols by Candlelight', ${`ev-${event.slice(0, 8)}`},
        'published', now() + interval '10 days', now() + interval '10 days 3 hours', 'Ridge Church'
      )
    `;
    await sql`
      insert into public.ticket_tiers (id, event_id, name, price_pesewas)
      values (${tier}::uuid, ${event}::uuid, 'Free', 0)
    `;
    await sql`
      insert into public.orders (
        id, organizer_id, event_id, status, buyer_email, buyer_phone, buyer_total_pesewas, ticket_pesewas
      ) values (
        ${freeOrder}::uuid, ${org}::uuid, ${event}::uuid, 'paid', 'buyer@example.test', '+233201110142', 0, 0
      )
    `;
    await sql`
      insert into public.tickets (id, order_id, event_id, tier_id, public_token, revocation)
      values (${freeTicket}::uuid, ${freeOrder}::uuid, ${event}::uuid, ${tier}::uuid, ${freeTicket.replaceAll("-", "") + "aa"}, 0)
    `;
    await sql`
      insert into public.orders (
        id, organizer_id, event_id, status, buyer_email, buyer_total_pesewas, ticket_pesewas
      ) values (
        ${paidOrder}::uuid, ${org}::uuid, ${event}::uuid, 'paid', 'other@example.test', 1000, 1000
      )
    `;
    return { freeOrder, paidOrder, freeTicket };
  }

  async function asUser(user: string, query: string): Promise<unknown> {
    return sql.begin(async (tx) => {
      await tx`select set_config('request.jwt.claim.sub', ${user}, true)`;
      const rows = await tx.unsafe(query);
      const first = rows[0] as { data?: unknown } | undefined;
      return first?.data;
    });
  }

  it("lists only the buyer's own order and cancels a free registration once", async () => {
    const { freeOrder, paidOrder, freeTicket } = await seed();
    const listed = (await asUser(buyer, "select public.buyer_my_tickets() as data")) as Array<{ reference: string }>;
    const refs = listed.map((row) => row.reference);
    expect(refs).toContain(`free_${freeOrder}`);
    expect(refs.some((ref) => ref.includes(paidOrder))).toBe(false);

    const hidden = (await asUser(other, `select public.buyer_receipt('free_${freeOrder}') as data`)) as {
      ok: boolean;
      error?: string;
    };
    expect(hidden).toEqual({ ok: false, error: "not_found" });

    const paid = (await asUser(other, `select public.cancel_free_registration('free_${paidOrder}') as data`)) as {
      ok: boolean;
      error?: string;
    };
    expect(paid.ok).toBe(false);

    const cancelled = (await asUser(buyer, `select public.cancel_free_registration('free_${freeOrder}') as data`)) as {
      ok: boolean;
      replay: boolean;
    };
    expect(cancelled).toEqual({ ok: true, replay: false });
    const [ticket] = await sql<{ voided_at: string | null; revocation: number }[]>`
      select voided_at, revocation from public.tickets where id = ${freeTicket}::uuid
    `;
    expect(ticket.voided_at).toBeTruthy();
    expect(ticket.revocation).toBe(1);

    const replay = (await asUser(buyer, `select public.cancel_free_registration('free_${freeOrder}') as data`)) as {
      ok: boolean;
      replay: boolean;
    };
    expect(replay).toEqual({ ok: true, replay: true });
    const [again] = await sql<{ revocation: number }[]>`
      select revocation from public.tickets where id = ${freeTicket}::uuid
    `;
    expect(again.revocation).toBe(1);
  });

  it("does not let anon call the buyer functions", async () => {
    await expect(
      sql.begin(async (tx) => {
        await tx`set local role anon`;
        await tx`select public.buyer_my_tickets()`;
      }),
    ).rejects.toThrow(/permission denied/i);
  });
});
