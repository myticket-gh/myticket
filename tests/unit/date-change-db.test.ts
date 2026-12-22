import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { afterAll, describe, expect, it } from "vitest";

/**
 * Date change, locked to the approved 012 choices.
 * SQL the implementation must provide (jsonb, security definer, search_path ''):
 *   request_date_change_code(uuid)
 *   change_event_date(uuid, text, timestamptz, timestamptz)
 *   choose_date_change(uuid[], text)  -- 'keep' or 'refund'
 *   close_expired_date_change_windows()
 * Email code hash matches cancel: encode(digest(convert_to(salt || ':' || code), 'sha256'), 'hex').
 * Known test code is 654321 with salt unit-salt and action change_date.
 * Tickets chosen together become one refund row. Shares follow cancel: ordered by
 * created_at, id; the last ticket gets ticket_pesewas % count.
 */

const adminUrl = "postgresql://postgres@127.0.0.1:5432/postgres";
const databaseUrl = "postgresql://postgres@127.0.0.1:5432/myticket_date_change";
const ORG = "44444444-4444-4444-4444-444444444444";
const ORG_B = "55555555-5555-5555-5555-555555555555";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1";
const USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2";
const USER_COHOST = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee5";
const USER_BUYER = "ffffffff-ffff-ffff-ffff-fffffffffff6";
const CODE = "654321";

type JsonResult = {
  ok?: boolean;
  error?: string;
  changes_left?: number;
  refund_id?: string;
  refund_reference?: string;
  already?: boolean;
  ticket_ids?: string[];
  refunds?: Array<{ refund_reference?: string; payment_reference?: string; amount_pesewas?: number }>;
};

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
    select ${ORG}::uuid, id, 'date-a', 'Date A', 300000, false from public.profiles where user_id = ${USER_A}::uuid
  `;
  await sql`
    insert into public.organizers (id, owner_profile_id, slug, display_name, sales_cap_pesewas, payout_ready)
    select ${ORG_B}::uuid, id, 'date-b', 'Date B', 300000, false from public.profiles where user_id = ${USER_B}::uuid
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

function future(days: number, hours = 0): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000 + hours * 60 * 60 * 1000);
}

async function callJson(
  sql: postgres.Sql,
  userId: string | null,
  role: string,
  query: (tx: postgres.TransactionSql) => Promise<JsonResult>,
): Promise<JsonResult> {
  try {
    return await sql.begin(async (tx) => {
      await tx.unsafe(`select set_config('request.jwt.claim.sub', '${userId ?? ""}', true)`);
      await tx.unsafe(`select set_config('request.jwt.claims', '{"sub":"${userId ?? ""}"}', true)`);
      await tx.unsafe(`set local role ${role}`);
      return await query(tx);
    });
  } catch (error) {
    return { ok: false, error: pgError(error) };
  }
}

async function requestCode(sql: postgres.Sql, userId: string | null, eventId: string, role = "authenticated") {
  return callJson(sql, userId, role, async (tx) => {
    const [row] = await tx<{ result: JsonResult }[]>`
      select public.request_date_change_code(${eventId}::uuid) as result
    `;
    return row?.result ?? { ok: false, error: "empty" };
  });
}

async function changeDate(
  sql: postgres.Sql,
  userId: string | null,
  eventId: string,
  code: string,
  start: Date,
  end: Date,
  role = "authenticated",
) {
  return callJson(sql, userId, role, async (tx) => {
    const [row] = await tx<{ result: JsonResult }[]>`
      select public.change_event_date(${eventId}::uuid, ${code}, ${start}::timestamptz, ${end}::timestamptz) as result
    `;
    return row?.result ?? { ok: false, error: "empty" };
  });
}

async function choose(sql: postgres.Sql, userId: string, ticketIds: string[], choice: "keep" | "refund") {
  return callJson(sql, userId, "authenticated", async (tx) => {
    const [row] = await tx<{ result: JsonResult }[]>`
      select public.choose_date_change(${ticketIds}::uuid[], ${choice}) as result
    `;
    return row?.result ?? { ok: false, error: "empty" };
  });
}

async function closeWindows(sql: postgres.Sql) {
  return callJson(sql, null, "service_role", async (tx) => {
    const [row] = await tx<{ result: JsonResult }[]>`
      select public.close_expired_date_change_windows() as result
    `;
    return row?.result ?? { ok: false, error: "empty" };
  });
}

async function addEvent(sql: postgres.Sql, id: string, slug: string, price: number) {
  const start = future(10);
  const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
  await sql`
    insert into public.events (id, organizer_id, title, slug, status, visibility, starts_at, ends_at, venue_name)
    values (${id}::uuid, ${ORG}::uuid, ${slug}, ${slug}, 'published', 'public', ${start}, ${end}, 'Accra')
  `;
  const tierId = crypto.randomUUID();
  await sql`
    insert into public.ticket_tiers (id, event_id, name, price_pesewas, quantity)
    values (${tierId}::uuid, ${id}::uuid, 'General', ${price}, 20)
  `;
  return tierId;
}

async function buyerId(sql: postgres.Sql) {
  const [row] = await sql<{ id: string }[]>`select id from public.profiles where user_id = ${USER_BUYER}::uuid`;
  return row.id;
}

async function paidTickets(
  sql: postgres.Sql,
  eventId: string,
  tierId: string,
  face: number,
  count: number,
  phone: string,
) {
  const buyer = await buyerId(sql);
  const [order] = await sql<{ id: string }[]>`
    insert into public.orders (
      organizer_id, event_id, buyer_profile_id, status, buyer_name, buyer_phone, buyer_email, currency,
      face_value_pesewas, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas
    ) values (
      ${ORG}::uuid, ${eventId}::uuid, ${buyer}::uuid, 'paid', 'Ama Mensah', ${phone}, 'ama@example.test', 'GHS',
      ${face}, ${face}, 200, 100, ${face + 300}
    ) returning id
  `;
  await sql`
    insert into public.order_items (order_id, tier_id, quantity, unit_price_pesewas, admits_count, line_ticket_pesewas)
    values (${order.id}::uuid, ${tierId}::uuid, ${count}, ${Math.floor(face / count)}, ${count}, ${face})
  `;
  const tickets: Array<{ id: string; token: string }> = [];
  for (let i = 0; i < count; i += 1) {
    const token = `date${order.id.replace(/-/g, "").slice(0, 12)}${i}token`.slice(0, 24);
    const created = new Date(Date.now() + i * 1000);
    const [ticket] = await sql<{ id: string }[]>`
      insert into public.tickets (
        order_id, event_id, tier_id, buyer_profile_id, revocation, public_token, holder_name, seq, created_at
      ) values (
        ${order.id}::uuid, ${eventId}::uuid, ${tierId}::uuid, ${buyer}::uuid, 0, ${token}, 'Ama Mensah', ${i + 1}, ${created}
      ) returning id
    `;
    await sql`
      insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
      values (${ticket.id}::uuid, ${`secret-${token}`}, ${`backup-${token}`}, 'unit-key')
    `;
    tickets.push({ id: ticket.id, token });
  }
  const reference = `mt_${order.id.replace(/-/g, "")}`;
  if (face > 0) {
    await sql`
      insert into public.payments (order_id, organizer_id, reference, status, amount_pesewas, currency, verified_at)
      values (${order.id}::uuid, ${ORG}::uuid, ${reference}, 'verified', ${face + 300}, 'GHS', now())
    `;
    await sql`select private.ledger_post_payment_verified((select id from public.payments where reference = ${reference}))`;
  }
  return { orderId: order.id, tickets, reference };
}

async function issueCode(sql: postgres.Sql, eventId: string, userId = USER_A) {
  await sql`
    insert into public.stepup_tokens (profile_id, code_hash, code_salt, action, event_id, expires_at, attempts)
    select p.id,
      encode(extensions.digest(pg_catalog.convert_to('unit-salt:654321', 'utf8'), 'sha256'), 'hex'),
      'unit-salt',
      'change_date',
      ${eventId}::uuid,
      now() + interval '10 minutes',
      0
    from public.profiles p
    where p.user_id = ${userId}::uuid
  `;
}

async function changeCount(sql: postgres.Sql, eventId: string) {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.date_changes where event_id = ${eventId}::uuid
  `;
  return row.n;
}

async function choiceStatus(sql: postgres.Sql, ticketId: string) {
  try {
    const [row] = await sql<{ status: string }[]>`
      select status from public.date_change_choices
      where ticket_id = ${ticketId}::uuid
      order by created_at desc
      limit 1
    `;
    return row?.status ?? "none";
  } catch {
    return "missing";
  }
}

async function freshStepUp(sql: postgres.Sql, userId: string) {
  await sql`
    insert into public.stepup_tokens (profile_id)
    select id from public.profiles where user_id = ${userId}::uuid
  `;
}

async function cancelAs(sql: postgres.Sql, userId: string, eventId: string): Promise<JsonResult> {
  return callJson(sql, userId, "authenticated", async (tx) => {
    const [row] = await tx<{ result: JsonResult }[]>`
      select public.cancel_event(${eventId}::uuid) as result
    `;
    return row?.result ?? { ok: false, error: "empty" };
  });
}

async function prepare(sql: postgres.Sql) {
  await resetAndMigrate(sql);
  await seed(sql);
}

async function reachable(): Promise<boolean> {
  const admin = postgres(adminUrl, { max: 1, connect_timeout: 2, onnotice: () => undefined });
  try {
    await admin.unsafe("select 1");
    await admin.unsafe("create database myticket_date_change").catch(() => undefined);
    return true;
  } catch {
    return false;
  } finally {
    await admin.end({ timeout: 1 }).catch(() => undefined);
  }
}

const ready = await reachable();
const required = process.env.CI === "true";

function suite(fn: () => void) {
  if (required && !ready) {
    describe("date change", () => {
      it("requires a reachable local Postgres", () => {
        expect(ready).toBe(true);
      });
    });
    return;
  }
  describe.skipIf(!ready)("date change", fn);
}

suite(() => {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  afterAll(async () => {
    await sql.end({ timeout: 2 });
  });

  it("emails only the owner a date-change code and does not return that code", async () => {
    await prepare(sql);
    const eventId = "11111111-1111-4111-8111-111111111111";
    await addEvent(sql, eventId, "date-stepup", 2000);
    const buyer = await requestCode(sql, USER_BUYER, eventId);
    const anon = await requestCode(sql, null, eventId, "anon");
    expect(buyer).toMatchObject({ ok: false, error: "forbidden" });
    expect(anon.ok).toBe(false);
    expect(anon.error === "forbidden" || /permission denied/i.test(anon.error ?? "")).toBe(true);
    const owner = await requestCode(sql, USER_A, eventId);
    expect(owner.ok, JSON.stringify(owner)).toBe(true);
    expect(JSON.stringify(owner)).not.toMatch(/\d{6}/);
    const [mail] = await sql<{ text: string }[]>`
      select coalesce(payload->>'text', '') as text
      from public.outbox_messages
      where template_id = 'change_date_code' and channel = 'email'
    `;
    expect(mail?.text ?? "").toMatch(/\b\d{6}\b/);
    const again = await requestCode(sql, USER_A, eventId);
    expect(again).toMatchObject({ ok: false, error: "too_soon" });
  });

  it("refuses a date change for anon, a buyer, a co-host, and another organiser", async () => {
    await prepare(sql);
    const eventId = "12121212-1212-4121-8121-121212121212";
    await addEvent(sql, eventId, "date-auth", 2000);
    await issueCode(sql, eventId);
    const start = future(20);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
    const anon = await changeDate(sql, null, eventId, CODE, start, end, "anon");
    const buyer = await changeDate(sql, USER_BUYER, eventId, CODE, start, end);
    const cohost = await changeDate(sql, USER_COHOST, eventId, CODE, start, end);
    const other = await changeDate(sql, USER_B, eventId, CODE, start, end);
    expect(anon.ok).toBe(false);
    expect(anon.error === "forbidden" || /permission denied/i.test(anon.error ?? "")).toBe(true);
    expect(buyer).toMatchObject({ ok: false, error: "forbidden" });
    expect(cohost).toMatchObject({ ok: false, error: "forbidden" });
    expect(other).toMatchObject({ ok: false, error: "forbidden" });
    expect(await changeCount(sql, eventId)).toBe(0);
  });

  it("refuses the owner without a fresh email code and writes nothing", async () => {
    await prepare(sql);
    const eventId = "13131313-1313-4131-8131-131313131313";
    await addEvent(sql, eventId, "date-code", 2000);
    const start = future(20);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
    const missing = await changeDate(sql, USER_A, eventId, "", start, end);
    expect(missing).toMatchObject({ ok: false, error: "step_up_required" });
    await issueCode(sql, eventId);
    const wrong = await changeDate(sql, USER_A, eventId, "000000", start, end);
    expect(wrong).toMatchObject({ ok: false, error: "bad_code" });
    expect(await changeCount(sql, eventId)).toBe(0);
    const [event] = await sql<{ status: string }[]>`select status from public.events where id = ${eventId}::uuid`;
    expect(event.status).toBe("published");
  });

  it("moves the date once, queues one notice per order, and opens a 14-day window", async () => {
    await prepare(sql);
    const eventId = "14141414-1414-4141-8141-141414141414";
    const tier = await addEvent(sql, eventId, "date-happy", 2000);
    const paid = await paidTickets(sql, eventId, tier, 2000, 1, "+233240000014");
    await issueCode(sql, eventId);
    const start = future(30);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
    const moved = await changeDate(sql, USER_A, eventId, CODE, start, end);
    expect(moved).toMatchObject({ ok: true, changes_left: 1 });
    const again = await changeDate(sql, USER_A, eventId, CODE, future(40), new Date(future(40).getTime() + 4 * 60 * 60 * 1000));
    expect(again).toMatchObject({ ok: false, error: "bad_code" });
    expect(await changeCount(sql, eventId)).toBe(1);
    const [event] = await sql<{ starts_at: Date; status: string }[]>`
      select starts_at, status from public.events where id = ${eventId}::uuid
    `;
    expect(event.status).toBe("published");
    expect(Math.abs(new Date(event.starts_at).getTime() - start.getTime())).toBeLessThan(2000);
    let closes = 0;
    try {
      const [row] = await sql<{ window_closes_at: Date }[]>`
        select window_closes_at from public.date_changes where event_id = ${eventId}::uuid
      `;
      closes = new Date(row.window_closes_at).getTime();
    } catch {
      closes = 0;
    }
    expect(closes).toBeGreaterThan(Date.now() + 13 * 24 * 60 * 60 * 1000);
    expect(closes).toBeLessThan(Date.now() + 15 * 24 * 60 * 60 * 1000);
    expect(await choiceStatus(sql, paid.tickets[0].id)).toBe("pending");
    const [audit] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log where action = 'event.date_changed'
    `;
    expect(audit.n).toBe(1);
    const [buyerMail] = await sql<{ n: number; text: string }[]>`
      select count(*)::int as n, coalesce(max(payload->>'text'), '') as text
      from public.outbox_messages
      where template_id = 'event_date_changed' and channel = 'email'
    `;
    const [whatsapp] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where template_id = 'event_date_changed' and channel = 'whatsapp'
    `;
    const [organiser] = await sql<{ n: number; text: string }[]>`
      select count(*)::int as n, coalesce(max(payload::text), '') as text
      from public.outbox_messages
      where template_id = 'event_date_changed_organiser'
    `;
    expect(buyerMail.n).toBe(1);
    expect(whatsapp.n).toBe(0);
    expect(organiser.n).toBe(1);
    expect(buyerMail.text).toContain("14 days");
    expect(buyerMail.text).not.toContain("working days");
    expect(buyerMail.text).toContain("Fees are non-refundable");
    expect(buyerMail.text).not.toMatch(/1-5 working days|1–5 working days/);
    expect(buyerMail.text.toLowerCase()).not.toContain("card");
    expect(organiser.text).toContain("Refunds come out of the ticket money we hold for this event.");
    expect(organiser.text).not.toContain("ama@example.test");
    expect(organiser.text).not.toContain("+233240000014");
    expect(organiser.text).not.toContain("out of your payouts");
  });

  it("allows two changes and refuses a third without cancelling the event", async () => {
    await prepare(sql);
    const eventId = "15151515-1515-4151-8151-151515151515";
    await addEvent(sql, eventId, "date-limit", 2000);
    const firstStart = future(20);
    const secondStart = future(40);
    const thirdStart = future(50);
    await issueCode(sql, eventId);
    expect(await changeDate(sql, USER_A, eventId, CODE, firstStart, new Date(firstStart.getTime() + 3_600_000))).toMatchObject({ ok: true });
    await issueCode(sql, eventId);
    expect(await changeDate(sql, USER_A, eventId, CODE, secondStart, new Date(secondStart.getTime() + 3_600_000))).toMatchObject({
      ok: true,
      changes_left: 0,
    });
    await issueCode(sql, eventId);
    const third = await changeDate(sql, USER_A, eventId, CODE, thirdStart, new Date(thirdStart.getTime() + 3_600_000));
    expect(third).toMatchObject({ ok: false, error: "no_changes_left" });
    expect(await changeCount(sql, eventId)).toBe(2);
    const [event] = await sql<{ starts_at: Date; status: string }[]>`
      select starts_at, status from public.events where id = ${eventId}::uuid
    `;
    expect(event.status).toBe("published");
    expect(Math.abs(new Date(event.starts_at).getTime() - secondStart.getTime())).toBeLessThan(2000);
  });

  it("refuses a new start more than 90 days out and does not cancel", async () => {
    await prepare(sql);
    const eventId = "16161616-1616-4161-8161-161616161616";
    await addEvent(sql, eventId, "date-far", 2000);
    await issueCode(sql, eventId);
    const start = future(91);
    const result = await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000));
    expect(result).toMatchObject({ ok: false, error: "too_far" });
    expect(await changeCount(sql, eventId)).toBe(0);
    const [event] = await sql<{ status: string }[]>`select status from public.events where id = ${eventId}::uuid`;
    expect(event.status).toBe("published");
  });

  it("does not create a second change when the same new date is submitted twice", async () => {
    await prepare(sql);
    const eventId = "17171717-1717-4171-8171-171717171717";
    await addEvent(sql, eventId, "date-twice", 2000);
    await issueCode(sql, eventId);
    const start = future(25);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, end)).toMatchObject({ ok: true });
    const replay = await changeDate(sql, USER_A, eventId, CODE, start, end);
    expect(replay.ok).toBe(true);
    expect(await changeCount(sql, eventId)).toBe(1);
    const [mails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages where template_id = 'event_date_changed_organiser'
    `;
    expect(mails.n).toBe(1);
  });

  it("refuses an ended, cancelled, already started, or paid-out event", async () => {
    await prepare(sql);
    const cases = [
      { id: "18181818-1818-4181-8181-181818181818", slug: "date-ended", patch: "update public.events set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day'" },
      { id: "18181818-1818-4181-8181-181818181819", slug: "date-cancelled", patch: "update public.events set status = 'cancelled'" },
      { id: "18181818-1818-4181-8181-18181818181a", slug: "date-started", patch: "update public.events set starts_at = now() - interval '1 hour', ends_at = now() + interval '3 hours'" },
    ];
    for (const item of cases) {
      await addEvent(sql, item.id, item.slug, 2000);
      await sql.unsafe(`${item.patch} where id = '${item.id}'`);
      await issueCode(sql, item.id);
      const start = future(20);
      const result = await changeDate(sql, USER_A, item.id, CODE, start, new Date(start.getTime() + 3_600_000));
      expect(result, item.slug).toMatchObject({ ok: false, error: "contact_support" });
      expect(await changeCount(sql, item.id)).toBe(0);
    }
    const paidOut = "18181818-1818-4181-8181-18181818181b";
    await addEvent(sql, paidOut, "date-paid-out", 2000);
    await sql`
      insert into public.ledger_journals (idempotency_key, kind, organizer_id, event_id)
      values ('payout-date-change', 'payout_released', ${ORG}::uuid, ${paidOut}::uuid)
    `;
    await issueCode(sql, paidOut);
    const start = future(20);
    const result = await changeDate(sql, USER_A, paidOut, CODE, start, new Date(start.getTime() + 3_600_000));
    expect(result).toMatchObject({ ok: false, error: "contact_support" });
    expect(await changeCount(sql, paidOut)).toBe(0);
    const [token] = await sql<{ consumed_at: Date | null }[]>`
      select consumed_at from public.stepup_tokens where event_id = ${paidOut}::uuid and action = 'change_date'
    `;
    expect(token.consumed_at).toBeNull();
  });

  it("marks an unanswered ticket kept after 14 days and does not refund it", async () => {
    await prepare(sql);
    const eventId = "19191919-1919-4191-8191-191919191919";
    const tier = await addEvent(sql, eventId, "date-keep-default", 2000);
    const paid = await paidTickets(sql, eventId, tier, 2000, 1, "+233240000019");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    try {
      await sql`update public.date_changes set window_closes_at = now() - interval '1 minute' where event_id = ${eventId}::uuid`;
    } catch {
      // The column arrives with the date-change migration.
    }
    await closeWindows(sql);
    expect(await choiceStatus(sql, paid.tickets[0].id)).toBe("kept");
    const [ticket] = await sql<{ voided_at: Date | null; token: string }[]>`
      select voided_at, public_token as token from public.tickets where id = ${paid.tickets[0].id}::uuid
    `;
    expect(ticket.voided_at).toBeNull();
    expect(ticket.token).toBe(paid.tickets[0].token);
    const [refunds] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
    expect(refunds.n).toBe(0);
  });

  it("refunds one ticket in a two-ticket order from held money", async () => {
    await prepare(sql);
    const eventId = "1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a";
    const tier = await addEvent(sql, eventId, "date-partial", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 2, "+23324000001a");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const refunded = await choose(sql, USER_BUYER, [paid.tickets[0].id], "refund");
    expect(refunded.ok).toBe(true);
    expect(refunded.refund_reference ?? "").toMatch(/^rf-/);
    expect(refunded.refund_reference).not.toBe(`rf-${paid.reference}`);
    const [order] = await sql<{ status: string }[]>`select status from public.orders where id = ${paid.orderId}::uuid`;
    expect(order.status).toBe("partly_refunded");
    const rows = await sql<{ id: string; voided_at: Date | null; revocation: number; token: string }[]>`
      select id, voided_at, revocation, public_token as token from public.tickets where order_id = ${paid.orderId}::uuid order by seq
    `;
    expect(rows[0].voided_at).not.toBeNull();
    expect(rows[0].revocation).toBe(1);
    expect(rows[1].voided_at).toBeNull();
    expect(rows[1].token).toBe(paid.tickets[1].token);
    const refunds = await sql<{ amount_pesewas: number; includes_fees: boolean; reason: string; reference: string }[]>`
      select amount_pesewas, includes_fees, reason, refund_reference as reference from public.refunds
    `;
    expect(refunds).toHaveLength(1);
    expect(refunds[0]).toMatchObject({ amount_pesewas: 500, includes_fees: false, reason: "date_change" });
    const [money] = await sql<{ ledger_held_pesewas: number; mismatch: boolean }[]>`
      select ledger_held_pesewas, mismatch from private.reconcile_event_money(${eventId}::uuid)
    `;
    expect(money.mismatch).toBe(false);
    expect(money.ledger_held_pesewas).toBe(500);
    const kept = await sql<{ result: { ok?: boolean; private_ciphertext?: string; starts_at?: string } }[]>`
      select public.pass_for_token(${paid.tickets[1].token}) as result
    `;
    const voided = await sql<{ result: { ok?: boolean; private_ciphertext?: string | null } }[]>`
      select public.pass_for_token(${paid.tickets[0].token}) as result
    `;
    expect(kept[0].result.ok).toBe(true);
    expect(kept[0].result.private_ciphertext).toBeTruthy();
    expect(Math.abs(new Date(kept[0].result.starts_at ?? 0).getTime() - start.getTime())).toBeLessThan(2000);
    expect(voided[0].result?.private_ciphertext ?? null).toBeNull();
  });

  it("refunds two tickets chosen together as one refund and two chosen apart as two refunds", async () => {
    await prepare(sql);
    const togetherId = "1b1b1b1b-1b1b-41b1-81b1-1b1b1b1b1b1b";
    const apartId = "1b1b1b1b-1b1b-41b1-81b1-1b1b1b1b1b1c";
    const togetherTier = await addEvent(sql, togetherId, "date-together", 1000);
    const apartTier = await addEvent(sql, apartId, "date-apart", 1000);
    const together = await paidTickets(sql, togetherId, togetherTier, 1000, 2, "+23324000001b");
    const apart = await paidTickets(sql, apartId, apartTier, 1000, 2, "+23324000001c");
    await issueCode(sql, togetherId);
    await issueCode(sql, apartId);
    const start = future(20);
    const end = new Date(start.getTime() + 3_600_000);
    expect(await changeDate(sql, USER_A, togetherId, CODE, start, end)).toMatchObject({ ok: true });
    expect(await changeDate(sql, USER_A, apartId, CODE, start, end)).toMatchObject({ ok: true });
    const oneCall = await choose(sql, USER_BUYER, together.tickets.map((ticket) => ticket.id), "refund");
    expect(oneCall.ok).toBe(true);
    const togetherRefunds = await sql<{ reference: string; amount_pesewas: number }[]>`
      select r.refund_reference as reference, r.amount_pesewas
      from public.refunds r
      join public.orders o on o.id = r.order_id
      where o.event_id = ${togetherId}::uuid
    `;
    expect(togetherRefunds).toHaveLength(1);
    expect(togetherRefunds[0].amount_pesewas).toBe(1000);
    expect(togetherRefunds[0].reference).toMatch(/^rf-/);
    const [items] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.refund_items ri
      join public.refunds r on r.id = ri.refund_id
      join public.orders o on o.id = r.order_id
      where o.event_id = ${togetherId}::uuid
    `;
    expect(items.n).toBe(2);
    expect((await choose(sql, USER_BUYER, [apart.tickets[0].id], "refund")).ok).toBe(true);
    expect((await choose(sql, USER_BUYER, [apart.tickets[1].id], "refund")).ok).toBe(true);
    const [apartCount] = await sql<{ n: number; total: number }[]>`
      select count(*)::int as n, coalesce(sum(r.amount_pesewas), 0)::int as total
      from public.refunds r
      join public.orders o on o.id = r.order_id
      where o.event_id = ${apartId}::uuid
    `;
    expect(apartCount.n).toBe(2);
    expect(apartCount.total).toBe(1000);
    const [apartOrder] = await sql<{ status: string }[]>`
      select status from public.orders where event_id = ${apartId}::uuid
    `;
    expect(apartOrder.status).toBe("refunded");
  });

  it("does not refund the same ticket twice when two requests race", async () => {
    await prepare(sql);
    const eventId = "1c1c1c1c-1c1c-41c1-81c1-1c1c1c1c1c1c";
    const tier = await addEvent(sql, eventId, "date-race", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+23324000001d");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const other = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
    try {
      await Promise.all([
        choose(sql, USER_BUYER, [paid.tickets[0].id], "refund"),
        choose(other, USER_BUYER, [paid.tickets[0].id], "refund"),
      ]);
    } finally {
      await other.end({ timeout: 2 });
    }
    const [refunds] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
    const [items] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.refund_items where ticket_id = ${paid.tickets[0].id}::uuid
    `;
    expect(refunds.n).toBe(1);
    expect(items.n).toBe(1);
  });

  it("puts the rounding remainder on the last ticket", async () => {
    await prepare(sql);
    const eventId = "1d1d1d1d-1d1d-41d1-81d1-1d1d1d1d1d1d";
    const tier = await addEvent(sql, eventId, "date-round", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 3, "+23324000001e");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    expect((await choose(sql, USER_BUYER, paid.tickets.map((ticket) => ticket.id), "refund")).ok).toBe(true);
    const shares = await sql<{ amount_pesewas: number }[]>`
      select ri.amount_pesewas
      from public.refund_items ri
      join public.tickets t on t.id = ri.ticket_id
      where t.order_id = ${paid.orderId}::uuid
      order by t.created_at, t.id
    `;
    expect(shares.map((row) => row.amount_pesewas)).toEqual([333, 333, 334]);
    const [refund] = await sql<{ amount_pesewas: number }[]>`select amount_pesewas from public.refunds`;
    expect(refund.amount_pesewas).toBe(1000);
  });

  it("cannot refund more than the order ticket price", async () => {
    await prepare(sql);
    const eventId = "1e1e1e1e-1e1e-41e1-81e1-1e1e1e1e1e1e";
    const tier = await addEvent(sql, eventId, "date-cap", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+23324000001f");
    const [payment] = await sql<{ id: string }[]>`select id from public.payments where reference = ${paid.reference}`;
    await sql`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (${paid.orderId}::uuid, ${payment.id}::uuid, 600, false, 'date_change', 'recorded')
    `;
    await expect(sql`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status)
      values (${paid.orderId}::uuid, ${payment.id}::uuid, 500, false, 'date_change', 'recorded')
    `).rejects.toThrow();
    const [total] = await sql<{ total: number }[]>`
      select coalesce(sum(amount_pesewas), 0)::int as total from public.refunds where order_id = ${paid.orderId}::uuid
    `;
    expect(total.total).toBeLessThanOrEqual(1000);
  });

  it("gives no refund window to a buyer who pays after the change", async () => {
    await prepare(sql);
    const eventId = "1f1f1f1f-1f1f-41f1-81f1-1f1f1f1f1f1f";
    const tier = await addEvent(sql, eventId, "date-after", 2000);
    const before = await paidTickets(sql, eventId, tier, 2000, 1, "+233240000021");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const after = await paidTickets(sql, eventId, tier, 2000, 1, "+233240000022");
    expect(await choiceStatus(sql, before.tickets[0].id)).toBe("pending");
    expect(await choiceStatus(sql, after.tickets[0].id)).toBe("none");
  });

  it("keeps a free ticket valid and does not create a refund", async () => {
    await prepare(sql);
    const eventId = "20202020-2020-4202-8202-202020202020";
    const tier = await addEvent(sql, eventId, "date-free", 0);
    const free = await paidTickets(sql, eventId, tier, 0, 1, "+233240000023");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const refused = await choose(sql, USER_BUYER, [free.tickets[0].id], "refund");
    expect(refused).toMatchObject({ ok: false, error: "nothing_to_refund" });
    const [ticket] = await sql<{ voided_at: Date | null }[]>`
      select voided_at from public.tickets where id = ${free.tickets[0].id}::uuid
    `;
    expect(ticket.voided_at).toBeNull();
    const [refunds] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
    expect(refunds.n).toBe(0);
    const [mail] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages
      where template_id = 'event_date_changed' and channel = 'email'
    `;
    expect(mail.n).toBe(1);
  });

  it("releases open holds and pending payments when the date changes", async () => {
    await prepare(sql);
    const eventId = "21212121-2121-4121-8121-212121212121";
    const tier = await addEvent(sql, eventId, "date-holds", 2000);
    const [pending] = await sql<{ id: string }[]>`
      insert into public.orders (
        organizer_id, event_id, status, buyer_name, buyer_phone, currency,
        face_value_pesewas, ticket_pesewas, booking_fee_pesewas, payment_fee_pesewas, buyer_total_pesewas
      ) values (
        ${ORG}::uuid, ${eventId}::uuid, 'pending_payment', 'Kofi', '+233240000024', 'GHS',
        2000, 2000, 200, 100, 2300
      ) returning id
    `;
    await sql`
      insert into public.ticket_holds (event_id, tier_id, quantity, expires_at, status, order_id)
      values (${eventId}::uuid, ${tier}::uuid, 1, now() + interval '10 minutes', 'active', ${pending.id}::uuid)
    `;
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const [hold] = await sql<{ status: string }[]>`select status from public.ticket_holds where event_id = ${eventId}::uuid`;
    const [order] = await sql<{ status: string }[]>`select status from public.orders where id = ${pending.id}::uuid`;
    expect(hold.status).toBe("released");
    expect(order.status).toBe("cancelled");
  });

  it("restarts the window on a second change and leaves an already refunded ticket refunded", async () => {
    await prepare(sql);
    const eventId = "22222222-2222-4222-8222-222222222222";
    const tier = await addEvent(sql, eventId, "date-second", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 2, "+233240000025");
    await issueCode(sql, eventId);
    const first = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, first, new Date(first.getTime() + 3_600_000))).toMatchObject({ ok: true });
    expect((await choose(sql, USER_BUYER, [paid.tickets[0].id], "refund")).ok).toBe(true);
    expect((await choose(sql, USER_BUYER, [paid.tickets[1].id], "keep")).ok).toBe(true);
    await issueCode(sql, eventId);
    const second = future(45);
    expect(await changeDate(sql, USER_A, eventId, CODE, second, new Date(second.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const [refunded] = await sql<{ voided_at: Date | null; n: number }[]>`
      select t.voided_at, count(ri.id)::int as n
      from public.tickets t
      left join public.refund_items ri on ri.ticket_id = t.id
      where t.id = ${paid.tickets[0].id}::uuid
      group by t.voided_at
    `;
    expect(refunded.voided_at).not.toBeNull();
    expect(refunded.n).toBe(1);
    expect(await choiceStatus(sql, paid.tickets[1].id)).toBe("pending");
    let closes = 0;
    try {
      const [row] = await sql<{ window_closes_at: Date }[]>`
        select window_closes_at from public.date_changes
        where event_id = ${eventId}::uuid
        order by created_at desc
        limit 1
      `;
      closes = new Date(row.window_closes_at).getTime();
    } catch {
      closes = 0;
    }
    expect(closes).toBeGreaterThan(Date.now() + 13 * 24 * 60 * 60 * 1000);
    const [mails] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.outbox_messages where template_id = 'event_date_changed_organiser'
    `;
    expect(mails.n).toBe(2);
  });

  it("refunds each remaining paid ticket once when the event is cancelled during an open window", async () => {
    await prepare(sql);
    const eventId = "23232323-2323-4232-8232-232323232323";
    const tier = await addEvent(sql, eventId, "date-cancel", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 2, "+233240000026");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    expect((await choose(sql, USER_BUYER, [paid.tickets[0].id], "refund")).ok).toBe(true);
    await freshStepUp(sql, USER_A);
    const cancelled = await cancelAs(sql, USER_A, eventId);
    expect(cancelled.ok).toBe(true);
    const reasons = await sql<{ ticket_id: string; reason: string }[]>`
      select ri.ticket_id, r.reason
      from public.refund_items ri
      join public.refunds r on r.id = ri.refund_id
      where ri.ticket_id in (${paid.tickets[0].id}::uuid, ${paid.tickets[1].id}::uuid)
    `;
    const forFirst = reasons.filter((row) => row.ticket_id === paid.tickets[0].id);
    const forSecond = reasons.filter((row) => row.ticket_id === paid.tickets[1].id);
    expect(forFirst.map((row) => row.reason)).toEqual(["date_change"]);
    expect(forSecond.map((row) => row.reason)).toEqual(["event_cancelled"]);
    expect(await choiceStatus(sql, paid.tickets[1].id)).not.toBe("pending");
  });

  it("blocks a clean event while a date-change window is open and does not invent a dispute", async () => {
    await prepare(sql);
    const eventId = "24242424-2424-4242-8242-242424242424";
    const tier = await addEvent(sql, eventId, "date-clean", 2000);
    await paidTickets(sql, eventId, tier, 2000, 1, "+233240000027");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const [block] = await sql<{ reason: string | null }[]>`
      select public.clean_event_block(${eventId}::uuid) as reason
    `;
    expect(block.reason).toBe("open_date_change_window");
    expect(block.reason ?? "").not.toMatch(/dispute/i);
  });

  it("still blocks a clean event on a needs_attention refund after the window closes", async () => {
    await prepare(sql);
    const eventId = "25252525-2525-4252-8252-252525252525";
    const tier = await addEvent(sql, eventId, "date-attention", 3000);
    const paid = await paidTickets(sql, eventId, tier, 3000, 1, "+233240000028");
    await sql`
      update public.events
      set starts_at = now() - interval '5 days', ends_at = now() - interval '4 days'
      where id = ${eventId}::uuid
    `;
    const [payment] = await sql<{ id: string }[]>`select id from public.payments where reference = ${paid.reference}`;
    await sql`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, last_error)
      values (${paid.orderId}::uuid, ${payment.id}::uuid, 3000, false, 'date_change', 'needs_attention', 'missing_refund_reference')
    `;
    const [block] = await sql<{ reason: string }[]>`
      select public.clean_event_block(${eventId}::uuid) as reason
    `;
    expect(block.reason).toBe("open_refund");
  });

  it("omits a refunded ticket from the gate pack and keeps the new time on the kept ticket", async () => {
    await prepare(sql);
    const eventId = "26262626-2626-4262-8262-262626262626";
    const tier = await addEvent(sql, eventId, "date-pack", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 2, "+233240000029");
    await issueCode(sql, eventId);
    const start = future(20);
    const end = new Date(start.getTime() + 3_600_000);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, end)).toMatchObject({ ok: true });
    expect((await choose(sql, USER_BUYER, [paid.tickets[0].id], "refund")).ok).toBe(true);
    expect((await choose(sql, USER_BUYER, [paid.tickets[1].id], "keep")).ok).toBe(true);
    await sql`
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('27272727-2727-4272-8272-272727272727', ${eventId}::uuid, 'Door', now() + interval '3 days')
    `;
    await sql`
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash, redeemed_at)
      values ('27272727-2727-4272-8272-272727272727', 'token-hash-date', 'session-hash-date', 'device-hash-date', now())
    `;
    const [pack] = await sql<{ result: { ok?: boolean; startsAt?: string; tickets?: Array<{ public_token?: string }> } }[]>`
      select public.gate_pack('session-hash-date', 'device-hash-date') as result
    `;
    const tokens = (pack.result.tickets ?? []).map((ticket) => ticket.public_token);
    expect(pack.result.ok).toBe(true);
    expect(tokens).toContain(paid.tickets[1].token);
    expect(tokens).not.toContain(paid.tickets[0].token);
    expect(Math.abs(new Date(pack.result.startsAt ?? 0).getTime() - start.getTime())).toBeLessThan(2000);
  });

  it("lets the organiser read their own choices and not another organiser's", async () => {
    await prepare(sql);
    const eventId = "28282828-2828-4282-8282-282828282828";
    const tier = await addEvent(sql, eventId, "date-rls", 2000);
    const paid = await paidTickets(sql, eventId, tier, 2000, 1, "+23324000002a");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const visible = async (userId: string) => {
      try {
        return await sql.begin(async (tx) => {
          await tx.unsafe(`select set_config('request.jwt.claim.sub', '${userId}', true)`);
          await tx.unsafe(`select set_config('request.jwt.claims', '{"sub":"${userId}"}', true)`);
          await tx.unsafe("set local role authenticated");
          const [row] = await tx<{ n: number }[]>`select count(*)::int as n from public.date_change_choices`;
          return row.n;
        });
      } catch {
        return -1;
      }
    };
    expect(await visible(USER_A)).toBeGreaterThan(0);
    expect(await visible(USER_B)).toBe(0);
    const inserted = await callJson(sql, USER_B, "authenticated", async (tx) => {
      await tx`
        insert into public.date_change_choices (ticket_id, status)
        values (${paid.tickets[0].id}::uuid, 'refunded')
      `;
      return { ok: true };
    });
    expect(inserted.ok).toBe(false);
    expect(await choiceStatus(sql, paid.tickets[0].id)).toBe("pending");
  });

  it("does not refund after the window closes", async () => {
    await prepare(sql);
    const eventId = "29292929-2929-4292-8292-292929292929";
    const tier = await addEvent(sql, eventId, "date-window-closed", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+233240000029");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    await sql`update public.date_changes set window_closes_at = now() - interval '1 minute' where event_id = ${eventId}::uuid`;
    expect(await choiceStatus(sql, paid.tickets[0].id)).toBe("pending");
    const refunded = await choose(sql, USER_BUYER, [paid.tickets[0].id], "refund");
    expect(refunded).toMatchObject({ ok: false, error: "choice_closed" });
    expect(await choiceStatus(sql, paid.tickets[0].id)).toBe("pending");
    const [ticket] = await sql<{ voided_at: Date | null }[]>`
      select voided_at from public.tickets where id = ${paid.tickets[0].id}::uuid
    `;
    const [refunds] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
    expect(ticket.voided_at).toBeNull();
    expect(refunds.n).toBe(0);
  });

  it("does not refund a ticket the buyer already kept while the window is open", async () => {
    await prepare(sql);
    const eventId = "2a2a2a2a-2a2a-42a2-82a2-2a2a2a2a2a2a";
    const tier = await addEvent(sql, eventId, "date-kept-refund", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+23324000002b");
    await issueCode(sql, eventId);
    const start = future(20);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    expect(await choose(sql, USER_BUYER, [paid.tickets[0].id], "keep")).toMatchObject({ ok: true });
    const refunded = await choose(sql, USER_BUYER, [paid.tickets[0].id], "refund");
    expect(refunded).toMatchObject({ ok: false, error: "choice_closed" });
    const [ticket] = await sql<{ voided_at: Date | null }[]>`
      select voided_at from public.tickets where id = ${paid.tickets[0].id}::uuid
    `;
    const [refunds] = await sql<{ n: number }[]>`select count(*)::int as n from public.refunds`;
    expect(ticket.voided_at).toBeNull();
    expect(refunds.n).toBe(0);
  });

  it("puts the new Accra time and the choice link in the buyer email", async () => {
    await prepare(sql);
    const eventId = "2b2b2b2b-2b2b-42b2-82b2-2b2b2b2b2b2b";
    const tier = await addEvent(sql, eventId, "date-mail-link", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+23324000002c");
    await issueCode(sql, eventId);
    const start = future(21);
    const end = new Date(start.getTime() + 3_600_000);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, end)).toMatchObject({ ok: true });
    const [label] = await sql<{ label: string }[]>`
      select to_char(${start}::timestamptz at time zone 'Africa/Accra', 'YYYY-MM-DD HH24:MI') as label
    `;
    const [mail] = await sql<{ text: string }[]>`
      select coalesce(payload->>'text', '') as text
      from public.outbox_messages
      where template_id = 'event_date_changed' and channel = 'email'
    `;
    expect(mail.text).toContain(label.label);
    expect(mail.text).toContain("Africa/Accra");
    expect(mail.text).toContain(`/c/${paid.reference}/date-change`);
    expect(mail.text).not.toContain("working days");
  });

  it("returns the signed-in buyer's live pending tickets for that payment", async () => {
    await prepare(sql);
    const eventId = "2c2c2c2c-2c2c-42c2-82c2-2c2c2c2c2c2c";
    const tier = await addEvent(sql, eventId, "date-buyer-page", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+23324000002d");
    await issueCode(sql, eventId);
    const start = future(22);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const loaded = await callJson(sql, USER_BUYER, "authenticated", async (tx) => {
      const [row] = await tx<{ result: JsonResult }[]>`
        select public.buyer_date_change_tickets(${paid.reference}) as result
      `;
      return row?.result ?? { ok: false, error: "empty" };
    });
    expect(loaded.ok).toBe(true);
    expect(loaded.ticket_ids ?? []).toContain(paid.tickets[0].id);
    const other = await callJson(sql, USER_B, "authenticated", async (tx) => {
      const [row] = await tx<{ result: JsonResult }[]>`
        select public.buyer_date_change_tickets(${paid.reference}) as result
      `;
      return row?.result ?? { ok: false, error: "empty" };
    });
    expect(other.ticket_ids ?? []).not.toContain(paid.tickets[0].id);
  });

  it("lists a ticket once after a second date change when the buyer has not chosen", async () => {
    await prepare(sql);
    const eventId = "32323232-3232-4323-8323-323232323232";
    const tier = await addEvent(sql, eventId, "date-buyer-once", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+233240000032");
    await issueCode(sql, eventId);
    const first = future(23);
    expect(await changeDate(sql, USER_A, eventId, CODE, first, new Date(first.getTime() + 3_600_000))).toMatchObject({ ok: true });
    expect(await choiceStatus(sql, paid.tickets[0].id)).toBe("pending");
    await issueCode(sql, eventId);
    const second = future(40);
    expect(await changeDate(sql, USER_A, eventId, CODE, second, new Date(second.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const loaded = await callJson(sql, USER_BUYER, "authenticated", async (tx) => {
      const [row] = await tx<{ result: JsonResult }[]>`
        select public.buyer_date_change_tickets(${paid.reference}) as result
      `;
      return row?.result ?? { ok: false, error: "empty" };
    });
    const ids = (loaded.ticket_ids ?? []).filter((id) => id === paid.tickets[0].id);
    expect(ids).toHaveLength(1);
  });

  it("updates only the refund whose rf- reference was noted", async () => {
    await prepare(sql);
    const eventId = "2d2d2d2d-2d2d-42d2-82d2-2d2d2d2d2d2d";
    const tier = await addEvent(sql, eventId, "date-note-target", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+23324000002e");
    const [payment] = await sql<{ id: string }[]>`select id from public.payments where reference = ${paid.reference}`;
    const [older] = await sql<{ id: string; refund_reference: string }[]>`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, created_at)
      values (${paid.orderId}::uuid, ${payment.id}::uuid, 400, false, 'date_change', 'recorded', now() - interval '2 minutes')
      returning id, refund_reference
    `;
    const [newer] = await sql<{ id: string; refund_reference: string }[]>`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, created_at)
      values (${paid.orderId}::uuid, ${payment.id}::uuid, 400, false, 'date_change', 'recorded', now())
      returning id, refund_reference
    `;
    await callJson(sql, null, "service_role", async (tx) => {
      const [row] = await tx<{ result: JsonResult }[]>`
        select public.note_refund_result(${older.refund_reference}, 400, true) as result
      `;
      return row?.result ?? { ok: false };
    });
    const rows = await sql<{ id: string; status: string }[]>`
      select id, status from public.refunds where id in (${older.id}::uuid, ${newer.id}::uuid)
    `;
    expect(rows.find((row) => row.id === older.id)?.status).toBe("sent");
    expect(rows.find((row) => row.id === newer.id)?.status).toBe("recorded");
  });

  it("does not update any refund when a payment reference matches more than one", async () => {
    await prepare(sql);
    const eventId = "31313131-3131-4313-8313-313131313131";
    const tier = await addEvent(sql, eventId, "date-note-ambiguous", 1000);
    const paid = await paidTickets(sql, eventId, tier, 1000, 1, "+233240000031");
    const [payment] = await sql<{ id: string }[]>`select id from public.payments where reference = ${paid.reference}`;
    const inserted = await sql<{ id: string }[]>`
      insert into public.refunds (order_id, payment_id, amount_pesewas, includes_fees, reason, status, created_at)
      values
        (${paid.orderId}::uuid, ${payment.id}::uuid, 400, false, 'date_change', 'recorded', now() - interval '2 minutes'),
        (${paid.orderId}::uuid, ${payment.id}::uuid, 400, false, 'date_change', 'recorded', now())
      returning id
    `;
    const noted = await callJson(sql, null, "service_role", async (tx) => {
      const [row] = await tx<{ result: JsonResult }[]>`
        select public.note_refund_result(${paid.reference}, 400, true) as result
      `;
      return row?.result ?? { ok: false };
    });
    expect(noted.ok).toBe(false);
    expect(noted.error).toBe("ambiguous_refund");
    const rows = await sql<{ id: string; status: string }[]>`
      select id, status from public.refunds where id in (${inserted[0].id}::uuid, ${inserted[1].id}::uuid)
    `;
    expect(rows.every((row) => row.status === "recorded")).toBe(true);
  });

  it("does not treat an earlier date as a replay of the current date", async () => {
    await prepare(sql);
    const eventId = "2e2e2e2e-2e2e-42e2-82e2-2e2e2e2e2e2e";
    await addEvent(sql, eventId, "date-replay-old", 1000);
    const first = future(18);
    const second = future(36);
    await issueCode(sql, eventId);
    expect(await changeDate(sql, USER_A, eventId, CODE, first, new Date(first.getTime() + 3_600_000))).toMatchObject({ ok: true });
    await issueCode(sql, eventId);
    expect(await changeDate(sql, USER_A, eventId, CODE, second, new Date(second.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const replay = await changeDate(sql, USER_A, eventId, "", first, new Date(first.getTime() + 3_600_000));
    expect(replay.ok).toBe(false);
    expect(["no_changes_left", "bad_code"]).toContain(replay.error);
    expect(await changeCount(sql, eventId)).toBe(2);
    const [event] = await sql<{ starts_at: Date }[]>`select starts_at from public.events where id = ${eventId}::uuid`;
    expect(Math.abs(new Date(event.starts_at).getTime() - second.getTime())).toBeLessThan(2000);
  });

  it("returns both refunds when two orders are chosen together", async () => {
    await prepare(sql);
    const eventId = "2f2f2f2f-2f2f-42f2-82f2-2f2f2f2f2f2f";
    const tier = await addEvent(sql, eventId, "date-two-orders", 1000);
    const first = await paidTickets(sql, eventId, tier, 1000, 1, "+23324000002f");
    const second = await paidTickets(sql, eventId, tier, 1000, 1, "+233240000030");
    await issueCode(sql, eventId);
    const start = future(19);
    expect(await changeDate(sql, USER_A, eventId, CODE, start, new Date(start.getTime() + 3_600_000))).toMatchObject({ ok: true });
    const chosen = await choose(sql, USER_BUYER, [first.tickets[0].id, second.tickets[0].id], "refund");
    expect(chosen.ok).toBe(true);
    const refs = (chosen.refunds ?? []).map((row) => row.refund_reference);
    expect(refs).toHaveLength(2);
    expect(new Set(refs).size).toBe(2);
    expect(refs.every((ref) => ref?.startsWith("rf-"))).toBe(true);
  });

  it("keeps anon off the new choice functions and the refund cap", async () => {
    await prepare(sql);
    const [row] = await sql<{
      choose: boolean;
      summary: boolean;
      cap: boolean;
      request_code: boolean;
      change: boolean;
      flag: boolean;
      cancel: boolean;
    }[]>`
      select
        has_function_privilege('anon', 'public.choose_date_change(uuid[], text)', 'execute') as choose,
        has_function_privilege('anon', 'public.date_change_summary(uuid)', 'execute') as summary,
        has_function_privilege('anon', 'private.guard_ticket_refund_cap()', 'execute') as cap,
        has_function_privilege('anon', 'public.request_date_change_code(uuid)', 'execute') as request_code,
        has_function_privilege('anon', 'public.change_event_date(uuid, text, timestamptz, timestamptz)', 'execute') as change,
        has_function_privilege('anon', 'public.event_has_date_change(uuid)', 'execute') as flag,
        has_function_privilege('anon', 'public.cancel_event(uuid)', 'execute') as cancel
    `;
    expect(row.choose).toBe(false);
    expect(row.summary).toBe(false);
    expect(row.cap).toBe(false);
    expect(row.request_code).toBe(false);
    expect(row.change).toBe(false);
    expect(row.flag).toBe(true);
    expect(row.cancel).toBe(false);
  });

  it("moves the date with the code from the owner email", async () => {
    await prepare(sql);
    const eventId = "3c3c3c3c-3c3c-43c3-83c3-3c3c3c3c3c3c";
    await addEvent(sql, eventId, "date-emailed-code", 1500);
    const requested = await requestCode(sql, USER_A, eventId);
    expect(requested.ok, JSON.stringify(requested)).toBe(true);
    const [mail] = await sql<{ text: string }[]>`
      select coalesce(payload->>'text', '') as text
      from public.outbox_messages
      where template_id = 'change_date_code' and payload->>'event_id' = ${eventId}
    `;
    const code = mail?.text?.match(/\b(\d{6})\b/)?.[1] ?? "";
    expect(code).toMatch(/^\d{6}$/);
    const start = future(21);
    const end = new Date(start.getTime() + 3_600_000);
    const moved = await changeDate(sql, USER_A, eventId, code, start, end);
    expect(moved, JSON.stringify(moved)).toMatchObject({ ok: true });
  });

  it("draws the date-change email code from gen_random_bytes", async () => {
    await prepare(sql);
    const [row] = await sql<{ def: string }[]>`
      select pg_get_functiondef('public.request_date_change_code(uuid)'::regprocedure) as def
    `;
    expect(row.def).toContain("gen_random_bytes");
    expect(row.def).not.toMatch(/pg_catalog\.random\s*\(|[^a-z_]random\s*\(/);
  });
});
