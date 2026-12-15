import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/myticket_slice1";
const sender = "d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1";
const recipient = "d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2";
const stranger = "d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3";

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
    describe("ticket transfers", () => {
      it("requires a reachable DATABASE_URL", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("ticket transfers", fn);
}

type Row = Record<string, unknown>;

suite(() => {
  let sql: postgres.Sql;

  beforeAll(async () => {
    sql = postgres(databaseUrl!, { max: 1 });
    await resetAndMigrate(sql);
    await sql`
      insert into auth.users (id, email) values
        (${sender}::uuid, 'ama@example.test'),
        (${recipient}::uuid, 'kofi@example.test'),
        (${stranger}::uuid, 'stranger@example.test')
    `;
    await sql`update public.profiles set display_name = 'Ama Mensah', phone = '0241110000' where user_id = ${sender}::uuid`;
    await sql`update public.profiles set display_name = 'Kofi Darko', phone = '0242220000' where user_id = ${recipient}::uuid`;
  }, 180_000);

  afterAll(async () => {
    await sql?.end({ timeout: 2 });
  });

  async function asUser<T>(uid: string | null, role: "anon" | "authenticated", run: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
    const result = await sql.begin(async (tx) => {
      await tx.unsafe(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ""]);
      await tx.unsafe(`select set_config('request.jwt.claim.role', $1, true)`, [role]);
      await tx.unsafe(`set local role ${role}`);
      return run(tx);
    });
    return result as T;
  }

  function call(tx: postgres.TransactionSql, fn: string, args: unknown[] = []) {
    const placeholders = args.map((_, index) => `$${index + 1}`).join(", ");
    return tx.unsafe(`select public.${fn}(${placeholders}) as result`, args as never[]);
  }

  it("calls every transfer function as sender, recipient, stranger, and anon", async () => {
    const [profile] = await sql<{ id: string }[]>`select id from public.profiles where user_id = ${sender}::uuid`;
    const org = crypto.randomUUID();
    const event = crypto.randomUUID();
    const soon = crypto.randomUUID();
    const order = crypto.randomUUID();
    const soonOrder = crypto.randomUUID();
    const ticket = crypto.randomUUID();
    const soonTicket = crypto.randomUUID();
    await sql`
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values (${org}::uuid, ${profile.id}::uuid, ${`x-${org.slice(0, 8)}`}, 'Xfer')
    `;
    await sql`
      insert into public.events (id, organizer_id, title, slug, status, starts_at, ends_at)
      values
        (${event}::uuid, ${org}::uuid, 'Accra Sunset Sessions', ${`s-${event.slice(0, 8)}`}, 'published', now() + interval '3 days', now() + interval '4 days'),
        (${soon}::uuid, ${org}::uuid, 'Soon', ${`s-${soon.slice(0, 8)}`}, 'published', now() + interval '30 minutes', now() + interval '2 hours')
    `;
    await sql`
      insert into public.orders (id, organizer_id, event_id, buyer_profile_id, status, buyer_email)
      values
        (${order}::uuid, ${org}::uuid, ${event}::uuid, ${profile.id}::uuid, 'paid', 'ama@example.test'),
        (${soonOrder}::uuid, ${org}::uuid, ${soon}::uuid, ${profile.id}::uuid, 'paid', 'ama@example.test')
    `;
    await sql`
      insert into public.tickets (id, order_id, event_id, buyer_profile_id, holder_name, public_token, public_key, revocation, seq)
      values
        (${ticket}::uuid, ${order}::uuid, ${event}::uuid, ${profile.id}::uuid, 'Ama Mensah', 'oldtokenoldtokenoldtoken01', 'old-public-key', 0, 0),
        (${soonTicket}::uuid, ${soonOrder}::uuid, ${soon}::uuid, ${profile.id}::uuid, 'Ama Mensah', 'soontokensoontokensoontoken', 'old-soon-key', 0, 0)
    `;
    await sql`
      insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
      values
        (${ticket}::uuid, 'old-private', 'old-backup', 'local'),
        (${soonTicket}::uuid, 'old-private', 'old-backup', 'local')
    `;

    const anonLookup = await asUser(null, "anon", async (tx) => (await call(tx, "claim_transfer_lookup", ["not-a-real-token-not-a-real-token-xxxx"]))[0] as Row);
    expect((anonLookup.result as Row).error).toBe("missing");
    await expect(asUser(null, "anon", (tx) => call(tx, "transfer_ticket", [ticket, "kofi@example.test"]))).rejects.toThrow(/permission denied/i);

    const strangerOffer = await asUser(stranger, "authenticated", async (tx) => (await call(tx, "transfer_ticket", [ticket, "kofi@example.test"]))[0] as Row);
    expect((strangerOffer.result as Row).error).toBe("not_holder");
    const strangerList = await asUser(stranger, "authenticated", async (tx) => (await call(tx, "my_ticket_transfers"))[0] as Row);
    expect(strangerList.result).toEqual([]);

    const own = await asUser(sender, "authenticated", async (tx) => (await call(tx, "transfer_ticket", [ticket, "ama@example.test"]))[0] as Row);
    expect((own.result as Row).error).toBe("own_contact");
    const late = await asUser(sender, "authenticated", async (tx) => (await call(tx, "transfer_ticket", [soonTicket, "kofi@example.test"]))[0] as Row);
    expect((late.result as Row).error).toBe("too_late");

    const offered = await asUser(sender, "authenticated", async (tx) => (await call(tx, "transfer_ticket", [ticket, "kofi@example.test"]))[0] as Row);
    const offer = offered.result as Row;
    expect(offer.ok).toBe(true);
    expect(offer.delivery).toBe("not_sent");
    expect(String(offer.token).length).toBeGreaterThanOrEqual(32);

    const [rotated] = await sql<{ public_token: string; revocation: number; key_id: string }[]>`
      select t.public_token, t.revocation, s.key_id
        from public.tickets t
        join public.ticket_secrets s on s.ticket_id = t.id
       where t.id = ${ticket}::uuid
    `;
    expect(rotated.public_token).not.toBe("oldtokenoldtokenoldtoken01");
    expect(rotated.revocation).toBeGreaterThan(0);
    expect(rotated.key_id).toBe("rotated-pending");
    const oldPass = await sql<{ result: Row | null }[]>`select private.pass_for_token('oldtokenoldtokenoldtoken01') as result`;
    expect(oldPass[0]?.result).toBeNull();
    const held = await sql<{ result: Row }[]>`select private.pass_for_token(${rotated.public_token}) as result`;
    expect(held[0]?.result.error).toBe("transfer_pending");

    const again = await asUser(sender, "authenticated", async (tx) => (await call(tx, "transfer_ticket", [ticket, "kofi@example.test"]))[0] as Row);
    expect((again.result as Row).error).toBe("pending");

    const [transfer] = await sql<{ id: string }[]>`select id from public.ticket_transfers where ticket_id = ${ticket}::uuid and status = 'pending'`;
    const recipientCancel = await asUser(recipient, "authenticated", async (tx) => (await call(tx, "cancel_transfer", [transfer.id]))[0] as Row);
    expect((recipientCancel.result as Row).error).toBe("not_sender");
    const strangerRows = await asUser(stranger, "authenticated", async (tx) => tx`select count(*)::int as n from public.ticket_transfers`);
    expect(strangerRows[0]?.n).toBe(0);
    const recipientRows = await asUser(recipient, "authenticated", async (tx) => tx`select count(*)::int as n from public.ticket_transfers`);
    expect(recipientRows[0]?.n).toBe(1);

    await sql`select set_config('myticket.return_transfer_code', 'on', false)`;
    await sql`update public.ticket_transfers set code_sent_at = now() - interval '2 minutes' where id = ${transfer.id}::uuid`;
    const started = await asUser(recipient, "authenticated", async (tx) => {
      await tx.unsafe(`select set_config('myticket.return_transfer_code', 'on', true)`);
      return (await call(tx, "claim_transfer_start", [offer.token]))[0] as Row;
    });
    const start = started.result as Row;
    expect(start.delivery).toBe("not_sent");
    expect(String(start.test_code)).toMatch(/^[0-9]{6}$/);

    await sql`select set_config('myticket.return_transfer_code', 'off', false)`;
    await sql`update public.ticket_transfers set code_sent_at = now() - interval '2 minutes' where id = ${transfer.id}::uuid`;
    const hidden = await asUser(recipient, "authenticated", async (tx) => (await call(tx, "claim_transfer_start", [offer.token, true]))[0] as Row);
    expect((hidden.result as Row).test_code).toBeUndefined();
    await sql`update public.ticket_transfers set code_sent_at = now() - interval '2 minutes' where id = ${transfer.id}::uuid`;
    const revealed = await sql.begin(async (tx) => {
      await tx.unsafe(`select set_config('request.jwt.claim.role', 'service_role', true)`);
      await tx.unsafe(`set local role service_role`);
      return (await call(tx, "claim_transfer_start", [offer.token, true]))[0] as Row;
    });
    const revealedCode = String((revealed.result as Row).test_code);
    expect(revealedCode).toMatch(/^[0-9]{6}$/);

    const wrong = await asUser(stranger, "authenticated", async (tx) => (await call(tx, "claim_transfer_verify", [offer.token, "000000", "Stranger"]))[0] as Row);
    expect((wrong.result as Row).error).toBe("wrong_code");
    const claimed = await asUser(null, "anon", async (tx) => (await call(tx, "claim_transfer_verify", [offer.token, revealedCode, "Kofi Darko"]))[0] as Row);
    expect((claimed.result as Row).ok).toBe(true);
    const second = await asUser(null, "anon", async (tx) => (await call(tx, "claim_transfer_verify", [offer.token, revealedCode, "Kofi Darko"]))[0] as Row);
    expect((second.result as Row).error).toBe("unavailable");
    const [holder] = await sql<{ holder_name: string; revocation: number }[]>`select holder_name, revocation from public.tickets where id = ${ticket}::uuid`;
    expect(holder.holder_name).toBe("Kofi Darko");
    expect(holder.revocation).toBeGreaterThan(rotated.revocation);

    const [outbox] = await sql<{ n: string }[]>`select count(*)::text as n from public.outbox_messages`;
    expect(outbox.n).toBe("0");

    await expect(
      asUser(sender, "authenticated", (tx) => tx`insert into public.ticket_transfers (ticket_id) values (${ticket}::uuid)`),
    ).rejects.toThrow(/permission denied/i);

    const reoffer = await asUser(recipient, "authenticated", async (tx) => (await call(tx, "transfer_ticket", [ticket, "nana@example.test"]))[0] as Row);
    const againOffer = reoffer.result as Row;
    expect(againOffer.ok).toBe(true);
    const [pending] = await sql<{ id: string; revocation: number }[]>`
      select tr.id, t.revocation
        from public.ticket_transfers tr
        join public.tickets t on t.id = tr.ticket_id
       where tr.ticket_id = ${ticket}::uuid and tr.status = 'pending'
    `;
    const cancelled = await asUser(recipient, "authenticated", async (tx) => (await call(tx, "cancel_transfer", [pending.id]))[0] as Row);
    expect((cancelled.result as Row).ok).toBe(true);
    const dead = await asUser(null, "anon", async (tx) => (await call(tx, "claim_transfer_lookup", [againOffer.token]))[0] as Row);
    expect((dead.result as Row).state).toBe("used");

    const expiredOffer = await asUser(recipient, "authenticated", async (tx) => (await call(tx, "transfer_ticket", [ticket, "nana@example.test"]))[0] as Row);
    const expiring = expiredOffer.result as Row;
    expect(expiring.ok).toBe(true);
    await sql`update public.ticket_transfers set expires_at = now() - interval '1 minute' where status = 'pending' and ticket_id = ${ticket}::uuid`;
    const expired = await asUser(null, "anon", async (tx) => (await call(tx, "claim_transfer_lookup", [expiring.token]))[0] as Row);
    expect((expired.result as Row).state).toBe("used");
    const [back] = await sql<{ status: string }[]>`
      select status from public.ticket_transfers where ticket_id = ${ticket}::uuid order by created_at desc limit 1
    `;
    expect(back.status).toBe("expired");
    const sealed = await sql<{ result: Row }[]>`
      select public.seal_rotated_ticket('short', 'x', 'x', 'local', 'x', 'x') as result
    `;
    expect(sealed[0]?.result.ok).toBe(false);
  });
});
