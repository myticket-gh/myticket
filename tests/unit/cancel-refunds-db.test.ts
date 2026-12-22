import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/myticket_slice1";
const ORG = "44444444-4444-4444-4444-444444444444";
const ORG_B = "55555555-5555-5555-5555-555555555555";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2";
const USER_COHOST = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee5";
const USER_BUYER = "ffffffff-ffff-ffff-ffff-fffffffffff6";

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

async function seed(sql: postgres.Sql) {
  await sql`
    insert into auth.users (id, email) values
      (${USER_A}::uuid, 'organiser-a@example.test'),
      (${USER_B}::uuid, 'organiser-b@example.test'),
      (${USER_COHOST}::uuid, 'cohost@example.test'),
      (${USER_BUYER}::uuid, 'buyer@example.test')
  `;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready)
    select ${ORG}::uuid, id, 'cancel-a', 'Cancel A', 300000, false from public.profiles where user_id = ${USER_A}::uuid
  `;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready)
    select ${ORG_B}::uuid, id, 'cancel-b', 'Cancel B', 300000, false from public.profiles where user_id = ${USER_B}::uuid
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    select ${ORG}::uuid, id, 'owner' from public.profiles where user_id = ${USER_A}::uuid
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    select ${ORG_B}::uuid, id, 'owner' from public.profiles where user_id = ${USER_B}::uuid
  `;
  await sql`
    insert into public.organizer_members (organizer_id, profile_id, role)
    select ${ORG}::uuid, id, 'cohost' from public.profiles where user_id = ${USER_COHOST}::uuid
  `;
}

function pgError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type CancelResult = {
  ok?: boolean;
  error?: string;
  orders_refunded?: number;
  refund_total_pesewas?: number;
  already?: boolean;
};

async function cancelAs(sql: postgres.Sql, userId: string | null, eventId: string, role = "authenticated"): Promise<CancelResult> {
  try {
    return await sql.begin(async (tx) => {
      if (userId) {
        await tx.unsafe(`select set_config('request.jwt.claim.sub', '${userId}', true)`);
        await tx.unsafe(`select set_config('request.jwt.claims', '{"sub":"${userId}"}', true)`);
      }
      await tx.unsafe(`set local role ${role}`);
      const [row] = await tx<{ result: CancelResult }[]>`
        select public.cancel_event(${eventId}::uuid) as result
      `;
      return row.result;
    });
  } catch (error) {
    return { ok: false, error: pgError(error) };
  }
}

async function addEvent(sql: postgres.Sql, id: string, slug: string, price: number) {
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility)
    values (${id}::uuid, ${ORG}::uuid, ${slug}, ${slug}, 'published', 'public')
  `;
  const tierId = crypto.randomUUID();
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values (${tierId}::uuid, ${id}::uuid, 'General', ${price}, 20)
  `;
  return tierId;
}

async function paidOrder(sql: postgres.Sql, eventId: string, tierId: string, face: number, phone: string) {
  const [order] = await sql<{ id: string }[]>`
    insert into public.orders (
      organizer_id, event_id, status, buyer_name, buyer_phone, buyer_email, currency,
      face_value_pesewas, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas
    ) values (
      ${ORG}::uuid, ${eventId}::uuid, 'paid', 'Ama Mensah', ${phone}, 'ama@example.test', 'GHS',
      ${face}, ${face}, 200, 100, ${face + 300}
    ) returning id
  `;
  await sql`
    insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
    values (${order.id}::uuid, ${tierId}::uuid, 1, ${face}, 1, ${face})
  `;
  const [ticket] = await sql<{ id: string }[]>`
    insert into public.tickets (order_id, revocation)
    values (${order.id}::uuid, 0) returning id
  `;
  await sql`
    insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
    values (${ticket.id}::uuid, 'secret-key', 'backup-code', 'unit-key')
  `;
  const reference = `mt_${order.id.replace(/-/g, "")}`;
  await sql`
    insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency, verified_at)
    values (${order.id}::uuid, ${ORG}::uuid, ${reference}, 'verified', ${face + 300}, 'GHS', now())
  `;
  return { orderId: order.id, ticketId: ticket.id, reference };
}

async function freshStepUp(sql: postgres.Sql, userId: string) {
  await sql`
    insert into public.stepup_tokens (profile_id)
    select id from public.profiles where user_id = ${userId}::uuid
  `;
}

const databaseUrl = localUrl(url);
const ready = databaseUrl ? await reachable(databaseUrl) : false;
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("cancel and refunds", () => {
      it("requires a reachable DATABASE_URL for integration tests", () => {
        expect(ready, `Postgres required at ${url}`).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("cancel and refunds", fn);
}

suite(() => {
  it("refuses cancel for an anon session, a buyer, a co-host, and another organiser", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "10101010-1010-1010-1010-101010101010";
      await addEvent(sql, eventId, "refuse-cancel", 1000);
      const anon = await cancelAs(sql, null, eventId, "anon");
      const buyer = await cancelAs(sql, USER_BUYER, eventId);
      const cohost = await cancelAs(sql, USER_COHOST, eventId);
      const other = await cancelAs(sql, USER_B, eventId);
      expect(
        anon.error === "forbidden" || /permission denied/i.test(anon.error ?? ""),
        JSON.stringify(anon),
      ).toBe(true);
      expect(buyer.error, JSON.stringify(buyer)).toBe("forbidden");
      expect(cohost.error, JSON.stringify(cohost)).toBe("forbidden");
      expect(other.error, JSON.stringify(other)).toBe("forbidden");
      const [event] = await sql<{ status: string }[]>`select status::text as status from public.events where id = ${eventId}::uuid`;
      expect(event.status).toBe("published");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("refuses an owner with no fresh email-code step-up and writes nothing", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "11111111-1111-1111-1111-111111111111";
      const tier = await addEvent(sql, eventId, "needs-step-up", 1000);
      await paidOrder(sql, eventId, tier, 1000, "+233240000001");
      const decided = await cancelAs(sql, USER_A, eventId);
      expect(decided.error, JSON.stringify(decided)).toBe("step_up_required");
      const [event] = await sql<{ status: string }[]>`select status::text as status from public.events where id = ${eventId}::uuid`;
      const [refunds] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
      const [outbox] = await sql<{ n: number }[]>`select count(*)::int as n from public.outbox_messages where template_id like 'event_cancelled%'`;
      const [audit] = await sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action = 'cancel_event'`;
      expect(event.status).toBe("published");
      expect(refunds.n).toBe(0);
      expect(outbox.n).toBe(0);
      expect(audit.n).toBe(0);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("cancels the event, refunds each paid order the ticket price, and voids every ticket", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "12121212-1212-1212-1212-121212121212";
      const tier = await addEvent(sql, eventId, "happy-cancel", 2500);
      const first = await paidOrder(sql, eventId, tier, 2500, "+233240000002");
      const second = await paidOrder(sql, eventId, tier, 2500, "+233240000003");
      await freshStepUp(sql, USER_A);
      const decided = await cancelAs(sql, USER_A, eventId);
      expect(decided.ok, JSON.stringify(decided)).toBe(true);
      expect(decided.orders_refunded).toBe(2);
      expect(decided.refund_total_pesewas).toBe(5000);
      const refunds = await sql<{ amount_pesewas: number; includes_fees: boolean; reason: string; status: string; order_id: string }[]>`
        select amount_pesewas, includes_fees, reason, status, order_id::text from public.refunds order by created_at
      `;
      expect(refunds).toHaveLength(2);
      for (const refund of refunds) {
        expect(refund.amount_pesewas).toBe(2500);
        expect(refund.includes_fees).toBe(false);
        expect(refund.reason).toBe("event_cancelled");
        expect(refund.status).toBe("recorded");
      }
      const orders = await sql<{ status: string }[]>`select status from public.orders where id in (${first.orderId}::uuid, ${second.orderId}::uuid)`;
      expect(orders.every((order) => order.status === "refunded")).toBe(true);
      const tickets = await sql<{ voided_at: string | null; revocation: number }[]>`
        select voided_at::text, revocation from public.tickets where order_id in (${first.orderId}::uuid, ${second.orderId}::uuid)
      `;
      expect(tickets.every((ticket) => ticket.voided_at && ticket.revocation === 1)).toBe(true);
      const [items] = await sql<{ n: number }[]>`select count(*)::int as n from public.refund_items`;
      expect(items.n).toBe(2);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("pressing cancel three times, including two at once, keeps one refund batch", async () => {
    const sql = postgres(databaseUrl!, { max: 2 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "13131313-1313-1313-1313-131313131313";
      const tier = await addEvent(sql, eventId, "once-only", 1500);
      await paidOrder(sql, eventId, tier, 1500, "+233240000004");
      await freshStepUp(sql, USER_A);
      const [first, second] = await Promise.all([cancelAs(sql, USER_A, eventId), cancelAs(sql, USER_A, eventId)]);
      const third = await cancelAs(sql, USER_A, eventId);
      const oks = [first, second, third].filter((row) => row.ok);
      expect(oks.length, JSON.stringify([first, second, third])).toBeGreaterThan(0);
      expect([first, second, third].some((row) => row.already === true || row.error === "already_cancelled")).toBe(true);
      const [refunds] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds where reason = 'event_cancelled'`;
      const [mails] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.outbox_messages where template_id = 'event_cancelled_refund'
      `;
      expect(refunds.n).toBe(1);
      expect(mails.n).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("voids a free order without a refund and refunds a payment that arrives after cancel at the ticket price only", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "14141414-1414-1414-1414-141414141414";
      const tier = await addEvent(sql, eventId, "late-after-cancel", 2000);
      const [held] = await sql<{ create_hold: { ok: boolean; order_id?: string } }[]>`
        select public.create_hold(${eventId}::uuid, ${tier}::uuid, 1, 'late-cancel-hold01') as create_hold
      `;
      expect(held.create_hold.ok, JSON.stringify(held.create_hold)).toBe(true);
      const [attempt] = await sql<{ create_payment_attempt: { ok: boolean; reference?: string; amount_pesewas?: number } }[]>`
        select public.create_payment_attempt(
          ${held.create_hold.order_id!}::uuid, 'late-cancel-pay-01', 'momo', 'mtn', 'Kojo Mensah', '+233240000005', 'kojo@example.test'
        ) as create_payment_attempt
      `;
      expect(attempt.create_payment_attempt.ok, JSON.stringify(attempt.create_payment_attempt)).toBe(true);
      const [free] = await sql<{ id: string }[]>`
        insert into public.orders (
          organizer_id, event_id, status, buyer_name, buyer_phone, currency,
          face_value_pesewas, ticket_pesewas, buyer_total_pesewas
        ) values (
          ${ORG}::uuid, ${eventId}::uuid, 'paid', 'Free Guest', '+233240000006', 'GHS', 0, 0, 0
        ) returning id
      `;
      await sql`insert into public.tickets (order_id, revocation) values (${free.id}::uuid, 0)`;
      await sql`update public.events set status = 'cancelled' where id = ${eventId}::uuid`;
      const [marked] = await sql<{ mark_order_paid: { ok?: boolean; result?: string; refund_pesewas?: number; includes_fees?: boolean } }[]>`
        select public.mark_order_paid(${attempt.create_payment_attempt.reference!}, ${attempt.create_payment_attempt.amount_pesewas!}, 'GHS') as mark_order_paid
      `;
      expect(marked.mark_order_paid.result, JSON.stringify(marked.mark_order_paid)).toBe("late_refund");
      expect(marked.mark_order_paid.includes_fees).toBe(false);
      const [order] = await sql<{ ticket_pesewas: number }[]>`
        select ticket_pesewas from public.orders where id = ${held.create_hold.order_id!}::uuid
      `;
      expect(marked.mark_order_paid.refund_pesewas).toBe(order.ticket_pesewas);
      expect(marked.mark_order_paid.refund_pesewas).not.toBe(attempt.create_payment_attempt.amount_pesewas);
      const [issued] = await sql<{ status: string }[]>`select status from public.orders where id = ${held.create_hold.order_id!}::uuid`;
      expect(issued.status).not.toBe("paid");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("refuses cancel after the event has ended and after money has been released", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const ended = "15151515-1515-1515-1515-151515151515";
      await addEvent(sql, ended, "already-ended", 1000);
      await sql`
        update public.events
        set status = 'ended', ends_at = now() - interval '2 hours'
        where id = ${ended}::uuid
      `;
      await freshStepUp(sql, USER_A);
      const endedResult = await cancelAs(sql, USER_A, ended);
      expect(endedResult.error, JSON.stringify(endedResult)).toBe("ended");
      const released = "16161616-1616-1616-1616-161616161616";
      const tier = await addEvent(sql, released, "already-released", 1000);
      const paid = await paidOrder(sql, released, tier, 1000, "+233240000007");
      await sql`select private.ledger_post_payment_verified((select id from public.payments where reference = ${paid.reference}))`;
      await sql`
        insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
        select 'payout:' || ${released}, 'payout_released', ${ORG}::uuid, ${released}::uuid
        where exists (
          select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'ledger_journals' and column_name = 'kind'
        )
      `;
      await freshStepUp(sql, USER_A);
      const releasedResult = await cancelAs(sql, USER_A, released);
      expect(releasedResult.error, JSON.stringify(releasedResult)).toBe("already_paid_out");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not sell a cancelled event", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "17171717-1717-1717-1717-171717171717";
      const tier = await addEvent(sql, eventId, "no-more-sales", 1000);
      await sql`update public.events set status = 'cancelled' where id = ${eventId}::uuid`;
      const [held] = await sql<{ create_hold: { ok: boolean; error?: string } }[]>`
        select public.create_hold(${eventId}::uuid, ${tier}::uuid, 1, 'cancelled-hold-0001') as create_hold
      `;
      expect(held.create_hold.ok, JSON.stringify(held.create_hold)).toBe(false);
      const [page] = await sql<{ public_event: { status?: string; found?: boolean } }[]>`
        select public.public_event('no-more-sales', '') as public_event
      `;
      expect(page.public_event.found).toBe(true);
      expect(page.public_event.status).toBe("cancelled");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("never refunds fees when an event is cancelled, including a coupon order", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "18181818-1818-1818-1818-181818181818";
      const tier = await addEvent(sql, eventId, "coupon-cancel", 4000);
      await paidOrder(sql, eventId, tier, 2000, "+233240000008");
      await sql`
        update public.orders set ticket_pesewas = 2000, face_value_pesewas = 2000, buyer_total_pesewas = 2300
        where event_id = ${eventId}::uuid
      `;
      await freshStepUp(sql, USER_A);
      const decided = await cancelAs(sql, USER_A, eventId);
      expect(decided.ok, JSON.stringify(decided)).toBe(true);
      const rows = await sql<{ includes_fees: boolean; amount_pesewas: number }[]>`
        select includes_fees, amount_pesewas from public.refunds where reason = 'event_cancelled'
      `;
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.includes_fees === false && row.amount_pesewas === 2000)).toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("keeps reconciliation at zero after a refund moves through every status", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "19191919-1919-1919-1919-191919191919";
      const tier = await addEvent(sql, eventId, "reconcile-refund", 3000);
      const paid = await paidOrder(sql, eventId, tier, 3000, "+233240000009");
      await sql`select private.ledger_post_payment_verified((select id from public.payments where reference = ${paid.reference}))`;
      const [payment] = await sql<{ id: string }[]>`select id from public.payments where reference = ${paid.reference}`;
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.orderId}::uuid, ${payment.id}::uuid, 3000, false, 'event_cancelled', 'recorded')
        returning id
      `;
      for (const status of ["recorded", "sent", "succeeded", "failed", "needs_attention"]) {
        await sql`update public.refunds set status = ${status} where id = ${refund.id}::uuid`;
        const [row] = await sql<{ mismatch: boolean }[]>`
          select mismatch from private.reconcile_event_money(${eventId}::uuid)
        `;
        expect(row.mismatch, status).toBe(false);
      }
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not add another journal when a refund is posted again", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "20202020-2020-2020-2020-202020202020";
      const tier = await addEvent(sql, eventId, "replay-journal", 1000);
      const paid = await paidOrder(sql, eventId, tier, 1000, "+233240000010");
      const [payment] = await sql<{ id: string }[]>`select id from public.payments where reference = ${paid.reference}`;
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.orderId}::uuid, ${payment.id}::uuid, 1000, false, 'late', 'recorded')
        returning id
      `;
      const count = async () => {
        const [row] = await sql<{ n: number }[]>`
          select count(*)::int as n from public.ledger_journals where refund_id = ${refund.id}::uuid
        `;
        return row.n;
      };
      const before = await count();
      await sql`select private.ledger_post_refund_by_id(${refund.id}::uuid)`;
      expect(await count()).toBe(before);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("does not invent a fee-including refund when Paystack reports a result for an unknown row", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "21212121-2121-2121-2121-212121212121";
      const tier = await addEvent(sql, eventId, "no-orphan", 1000);
      const paid = await paidOrder(sql, eventId, tier, 1000, "+233240000011");
      const [noted] = await sql<{ note_refund_result: { ok?: boolean; error?: string; status?: string } }[]>`
        select public.note_refund_result(${paid.reference}, 1000, true) as note_refund_result
      `;
      expect(noted.note_refund_result.error, JSON.stringify(noted.note_refund_result)).toBe("no_refund_row");
      const [rows] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
      expect(rows.n).toBe(0);
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        select ${paid.orderId}::uuid, id, 1000, false, 'late', 'recorded' from public.payments where reference = ${paid.reference}
        returning id
      `;
      const [ok] = await sql<{ note_refund_result: { status?: string } }[]>`
        select public.note_refund_result(${paid.reference}, 1000, true) as note_refund_result
      `;
      expect(ok.note_refund_result.status).toBe("sent");
      const [failed] = await sql<{ note_refund_result: { status?: string } }[]>`
        select public.note_refund_result(${paid.reference}, 1000, false) as note_refund_result
      `;
      expect(failed.note_refund_result.status).toBe("failed");
      const [stored] = await sql<{ status: string }[]>`select status from public.refunds where id = ${refund.id}::uuid`;
      expect(stored.status).toBe("failed");
      const [attention] = await sql<{ note_refund_result: { status?: string } }[]>`
        select public.note_refund_result(${paid.reference}, 1000, false, 'missing_refund_reference') as note_refund_result
      `;
      expect(attention.note_refund_result.status).toBe("needs_attention");
      const [storedAttention] = await sql<{ status: string; last_error: string | null; next_try_at: Date | null }[]>`
        select status, last_error, next_try_at from public.refunds where id = ${refund.id}::uuid
      `;
      expect(storedAttention.status).toBe("needs_attention");
      expect(storedAttention.last_error).toBe("missing_refund_reference");
      expect(storedAttention.next_try_at).toBeNull();
      const dueAttention = await sql<{ reference: string }[]>`select reference from public.list_due_refunds()`;
      expect(dueAttention.map((row) => row.reference)).not.toContain(paid.reference);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("retries a recorded refund that has been waiting, and not one just created", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "22222222-2222-2222-2222-222222222222";
      const tier = await addEvent(sql, eventId, "due-refunds", 1000);
      const oldPaid = await paidOrder(sql, eventId, tier, 1000, "+233240000012");
      const freshPaid = await paidOrder(sql, eventId, tier, 1000, "+233240000013");
      await sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, created_at)
        select ${oldPaid.orderId}::uuid, id, 1000, false, 'late', 'recorded', now() - interval '3 minutes'
        from public.payments where reference = ${oldPaid.reference}
      `;
      await sql`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        select ${freshPaid.orderId}::uuid, id, 1000, false, 'late', 'recorded'
        from public.payments where reference = ${freshPaid.reference}
      `;
      const due = await sql<{ reference: string }[]>`select reference from public.list_due_refunds()`;
      expect(due.map((row) => row.reference)).toContain(oldPaid.reference);
      expect(due.map((row) => row.reference)).not.toContain(freshPaid.reference);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("keeps one amount-mismatch refund when two notices arrive together", async () => {
    const sql = postgres(databaseUrl!, { max: 2 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "23232323-2323-2323-2323-232323232323";
      const tier = await addEvent(sql, eventId, "mismatch-race", 1000);
      const [order] = await sql<{ id: string }[]>`
        insert into public.orders (
          organizer_id, event_id, status, currency, ticket_pesewas, buyer_total_pesewas, face_value_pesewas
        ) values (${ORG}::uuid, ${eventId}::uuid, 'pending_payment', 'GHS', 1000, 1300, 1000)
        returning id
      `;
      await sql`
        insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
        values (${order.id}::uuid, ${tier}::uuid, 1, 1000, 1, 1000)
      `;
      await sql`
        insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency)
        values (${order.id}::uuid, ${ORG}::uuid, 'mt_mismatch_race', 'pending', 1300, 'GHS')
      `;
      await sql.unsafe(`
        create or replace function public.slow_refund_insert() returns trigger language plpgsql as $fn$
        begin
          perform pg_sleep(0.3);
          return new;
        end;
        $fn$;
        drop trigger if exists slow_refund_insert on public.refunds;
        create trigger slow_refund_insert before insert on public.refunds
        for each row execute function public.slow_refund_insert();
      `);
      const calls = await Promise.all([
        sql`select public.mark_order_paid('mt_mismatch_race', 1, 'GHS') as result`.catch((error) => ({ error: pgError(error) })),
        sql`select public.mark_order_paid('mt_mismatch_race', 1, 'GHS') as result`.catch((error) => ({ error: pgError(error) })),
      ]);
      const errors = calls.filter((row) => "error" in row);
      expect(errors, JSON.stringify(calls)).toHaveLength(0);
      const [rows] = await sql<{ n: number }[]>`
        select count(*)::int as n from public.refunds where reason = 'amount_mismatch'
      `;
      expect(rows.n).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("treats a failed refund as still open for a clean event, and ignores disputes", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "24242424-2424-2424-2424-242424242424";
      const tier = await addEvent(sql, eventId, "failed-open", 50000);
      const paid = await paidOrder(sql, eventId, tier, 50000, "+233240000014");
      for (let index = 0; index < 20; index += 1) {
        const [ticket] = await sql<{ id: string }[]>`insert into public.tickets (order_id) values (${paid.orderId}::uuid) returning id`;
        await sql`
          insert into public.ticket_scans (ticket_id, admitted, counts_as_qr, method)
          values (${ticket.id}::uuid, true, true, 'qr')
        `;
      }
      await sql`
        update public.events set status = 'ended', ends_at = now() - interval '73 hours'
        where id = ${eventId}::uuid
      `;
      const [payment] = await sql<{ id: string }[]>`select id from public.payments where reference = ${paid.reference}`;
      const [refund] = await sql<{ id: string }[]>`
        insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
        values (${paid.orderId}::uuid, ${payment.id}::uuid, 50000, false, 'late', 'failed')
        returning id
      `;
      const [failed] = await sql<{ clean_event_block: string }[]>`
        select public.clean_event_block(${eventId}::uuid) as clean_event_block
      `;
      expect(failed.clean_event_block, "failed stays open; disputes are not stored").toBe("open_refund");
      await sql`update public.refunds set status = 'sent' where id = ${refund.id}::uuid`;
      const [sent] = await sql<{ clean_event_block: string }[]>`
        select public.clean_event_block(${eventId}::uuid) as clean_event_block
      `;
      expect(sent.clean_event_block).not.toBe("open_refund");
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("lets an organiser read refund progress for their event only, with no buyer phone or email", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "25252525-2525-2525-2525-252525252525";
      const tier = await addEvent(sql, eventId, "private-progress", 1000);
      await paidOrder(sql, eventId, tier, 1000, "+233240000015");
      let own = "";
      try {
        const rows = await sql.begin(async (tx) => {
          await tx.unsafe(`select set_config('request.jwt.claim.sub', '${USER_A}', true)`);
          await tx.unsafe(`set local role authenticated`);
          return tx.unsafe(`select public.event_refund_progress('${eventId}') as result`);
        });
        own = JSON.stringify(rows);
      } catch (error) {
        own = pgError(error);
      }
      expect(own).not.toMatch(/buyer_phone|buyer_email|\+233|ama@example/);
      expect(own).toMatch(/Ama Mensah/);
      let other = "";
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(`select set_config('request.jwt.claim.sub', '${USER_B}', true)`);
          await tx.unsafe(`set local role authenticated`);
          await tx.unsafe(`select public.event_refund_progress('${eventId}')`);
        });
        other = "rows";
      } catch (error) {
        other = pgError(error);
      }
      expect(other === "forbidden" || other.includes("forbidden") || other === "[]").toBe(true);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("serves a refunded ticket with no private key", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "26262626-2626-2626-2626-262626262626";
      const tier = await addEvent(sql, eventId, "void-ticket", 1000);
      const paid = await paidOrder(sql, eventId, tier, 1000, "+233240000016");
      await sql`update public.orders set status = 'refunded' where id = ${paid.orderId}::uuid`;
      await sql`update public.tickets set voided_at = now(), revocation = revocation + 1 where id = ${paid.ticketId}::uuid`;
      let body = "";
      try {
        const [row] = await sql<{ result: unknown }[]>`
          select public.ticket_refund_state(${paid.reference}) as result
        `;
        body = JSON.stringify(row.result);
      } catch (error) {
        body = pgError(error);
      }
      expect(body).not.toMatch(/secret-key|private_key|backup/);
      expect(body).toMatch(/refunded|in_progress/);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });

  it("queues one buyer notice and one organiser notice, and an audit row, without repeating them", async () => {
    const sql = postgres(databaseUrl!, { max: 1 });
    try {
      await resetAndMigrate(sql);
      await seed(sql);
      const eventId = "27272727-2727-2727-2727-272727272727";
      const tier = await addEvent(sql, eventId, "notices", 1800);
      await paidOrder(sql, eventId, tier, 1800, "+233240000017");
      await freshStepUp(sql, USER_A);
      await cancelAs(sql, USER_A, eventId);
      await freshStepUp(sql, USER_A);
      await cancelAs(sql, USER_A, eventId);
      const mails = await sql<{ template_id: string; payload: { text?: string; to?: string } }[]>`
        select template_id, payload from public.outbox_messages
        where template_id in ('event_cancelled_refund', 'event_cancelled_organiser')
      `;
      const buyer = mails.filter((row) => row.template_id === "event_cancelled_refund");
      const organiser = mails.filter((row) => row.template_id === "event_cancelled_organiser");
      expect(buyer).toHaveLength(1);
      expect(organiser).toHaveLength(1);
      expect(JSON.stringify(organiser)).not.toMatch(/\+233|ama@example/);
      expect(JSON.stringify(buyer)).toMatch(/14 working days/);
      expect(JSON.stringify(buyer)).toMatch(/Fees are non-refundable/);
      expect(JSON.stringify(buyer)).not.toMatch(/1-5 working days/);
      const [audit] = await sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action = 'cancel_event'`;
      expect(audit.n).toBe(1);
    } finally {
      await sql.end({ timeout: 2 });
    }
  });
});
