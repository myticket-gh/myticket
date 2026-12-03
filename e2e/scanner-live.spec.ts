import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { installHostedPgcrypto } from "../tests/helpers/hosted-pgcrypto";

import { hashGateValue } from "@/lib/scanner/gate-server";
import { FIXED_WINDOW, bytesToBase64Url } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";

test.describe.configure({ mode: "serial" });

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function admittedCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ admitted?: boolean }>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    return scans.filter((scan) => scan.admitted).length;
  });
}

async function expireDoor() {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  await sql.unsafe(
    `update public.gate_links set expires_at = null where event_id = '${eventId}';
     update public.events set ends_at = now() - interval '48 hours' where id = '${eventId}';`,
  );
  await sql.end({ timeout: 1 }).catch(() => undefined);
}

let doorToken = "e2eDoorToken0123456789abcdef";
let doorsOpened = 0;
let secondQr = "";
const doorCode = "246810";
const eventId = "c3333333-3333-4333-8333-333333333333";
const databaseUrl = "postgresql://postgres@127.0.0.1:5432/myticket_e2e";

function preprocess(name: string, source: string): string {
  if (!name.includes("20251201000006")) return source;
  return source.replace(/create extension if not exists pg_cron with schema extensions;/g, "select 1;").replace(/do \$net\$[\s\S]*?\$net\$;/g, "select 1;");
}

async function seed(): Promise<string> {
  doorsOpened += 1;
  doorToken = `e2eDoorToken0123456789abc${String(doorsOpened).padStart(3, "0")}`;
  const admin = postgres("postgresql://postgres@127.0.0.1:5432/postgres", { max: 1, onnotice: () => undefined });
  await admin.unsafe("select pg_terminate_backend(pid) from pg_stat_activity where datname = 'myticket_e2e' and pid <> pg_backend_pid()").catch(() => undefined);
  await admin.unsafe("drop database if exists myticket_e2e").catch(() => undefined);
  await admin.unsafe("create database myticket_e2e");
  await admin.end({ timeout: 1 }).catch(() => undefined);

  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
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

  const keys = newTicketKey();
  const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
  const publicToken = bytesToBase64Url(tokenBytes);
  const qr = signWindow(keys.privateKey, tokenBytes, FIXED_WINDOW, 0);
  const otherKeys = newTicketKey();
  const otherBytes = crypto.getRandomValues(new Uint8Array(16));
  const otherToken = bytesToBase64Url(otherBytes);
  secondQr = signWindow(otherKeys.privateKey, otherBytes, FIXED_WINDOW, 0);
  const tokenHash = await hashGateValue(doorToken);
  const codeHash = await hashGateValue(doorCode);
  await sql.unsafe(`
    insert into auth.users (id) values ('cccccccc-cccc-cccc-cccc-ccccccccccc4');
    delete from public.profiles where user_id = 'cccccccc-cccc-cccc-cccc-ccccccccccc4';
    insert into public.profiles (id, user_id, display_name, role)
    values ('33333333-3333-4333-8333-333333333334', 'cccccccc-cccc-cccc-cccc-ccccccccccc4', 'Owner', 'organiser');
    insert into public.organizers (id, owner_profile_id, slug, display_name)
    values ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333334', 'e2e-gate', 'E2E');
    insert into public.organizer_members (organizer_id, profile_id, role)
    values ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333334', 'owner');
    insert into public.events (id, organizer_id, title, slug, status, ends_at)
    values ('${eventId}', '44444444-4444-4444-8444-444444444444', 'Door night', 'door-night', 'published', now() + interval '2 days');
    insert into public.orders (id, organizer_id, event_id, status, buyer_phone, buyer_name)
    values ('88888888-8888-4888-8888-888888888888', '44444444-4444-4444-8444-444444444444', '${eventId}', 'paid', '+233240008891', '王伟');
  `);
  await sql.begin(async (tx) => {
    await tx.unsafe("set local role service_role");
    await tx.unsafe(
      `insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr)
       values ('12121212-1212-4121-8121-121212121299', '88888888-8888-4888-8888-888888888888', $1::uuid, $2, $3, '王伟', 0, true)`,
      [eventId, publicToken, bytesToBase64Url(keys.publicKey)],
    );
    await tx.unsafe(
      `insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr)
       values ('12121212-1212-4121-8121-121212121298', '88888888-8888-4888-8888-888888888888', $1::uuid, $2, $3, 'Ama Boateng', 0, true)`,
      [eventId, otherToken, bytesToBase64Url(otherKeys.publicKey)],
    );
    await tx.unsafe(
      `select public.create_gate_link($1::uuid, $2::uuid, 'Door', $3, $4, now() + interval '15 minutes', null)`,
      ["33333333-3333-4333-8333-333333333334", eventId, tokenHash, codeHash],
    );
  });
  await sql.end({ timeout: 1 }).catch(() => undefined);
  return qr;
}

test("redeem, scan offline, reload amber, then sync the database count", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.evaluate(async () => {
    const ready = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    await ready.update().catch(() => undefined);
  });
  await page.reload();
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByText("王伟")).toBeVisible();
  await page.reload();
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "ALREADY SCANNED" })).toBeVisible();
  const shown = await page.locator("main [role='alert']").innerText();
  const stored = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ scannedAt?: string; admitted?: boolean }>>((resolve, reject) => {
      const tx = database.transaction("kv", "readonly");
      const read = tx.objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    return scans.find((scan) => scan.admitted)?.scannedAt ?? "";
  });
  expect(stored.length).toBeGreaterThan(10);
  expect(shown).toContain(stored);
  await page.context().setOffline(false);
  await page.reload();
  await expect(page.getByRole("button", { name: "Sync" })).toBeVisible();
  const synced = page.waitForResponse((response) => response.url().includes("/api/gate/sync"));
  await page.getByRole("button", { name: "Sync" }).click();
  const response = await synced;
  expect(response.status(), await response.text()).toBe(200);
  await expect(page.getByText("Synced.")).toBeVisible();
  await page.goto(`/organizer/events/${eventId}/gate`);
  await expect(page.getByText("Checked in:")).toBeVisible();
  await expect(page.locator("main").getByText("1", { exact: true })).toBeVisible();
});

test("shows a rejected scan instead of saying the sync worked", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect.poll(async () => page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ scannedAt?: string; admitted?: boolean }>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    return scans.some((scan) => scan.admitted && (scan.scannedAt?.length ?? 0) > 10);
  })).toBe(true);
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ scannedAt?: string }>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    const rewritten = scans.map((scan) => ({ ...scan, scannedAt: "2000-01-01T00:00:00.000Z" }));
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction("kv", "readwrite");
      tx.objectStore("kv").put(rewritten, "scans");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.getByText(/1 rejected/)).toBeVisible();
  await expect(page.locator("main [role='alert']")).toContainText("Before this phone opened the list");
  await expect(page.getByText("Before this phone opened the list")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "VALID" })).toHaveCount(0);
  await expect(page.getByText("Synced.")).toHaveCount(0);
});

test("says the door link expired instead of saying the phone is offline", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expireDoor();
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Sync refused: this door link has expired");
  await expect(page.getByText("Sync refused: this door link has expired")).toHaveCount(1);
  await expect(page.getByText("Still offline.")).toHaveCount(0);
  await axe(page);
});

test("an online scan shows a refused door instead of a green result", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expireDoor();
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Sync refused: this door link has expired");
  await expect(page.getByText("Sync refused: this door link has expired")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "VALID" })).toHaveCount(0);
  await expect(page.getByText("Still offline.")).toHaveCount(0);
  await axe(page);
});

test("a refused scan is spoken once", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expireDoor();
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByText("Sync refused: this door link has expired")).toHaveCount(1);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await axe(page);
  }
});

test("the next scan is announced without the previous rejected sync", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect.poll(async () => page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ scannedAt?: string; admitted?: boolean }>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    return scans.some((scan) => scan.admitted && (scan.scannedAt?.length ?? 0) > 10);
  })).toBe(true);
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ scannedAt?: string }>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    const rewritten = scans.map((scan) => ({ ...scan, scannedAt: "2000-01-01T00:00:00.000Z" }));
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction("kv", "readwrite");
      tx.objectStore("kv").put(rewritten, "scans");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.getByText(/1 rejected/)).toBeVisible();
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "ALREADY SCANNED" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByText("Synced.")).toBeVisible();
  await expect(page.locator("main [role='alert']")).not.toContainText(/rejected/i);
  await axe(page);
});

test("a refused scan stays refused after reload and does not count as admitted", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expireDoor();
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Sync refused: this door link has expired");
  await page.reload();
  expect(await admittedCount(page)).toBe(0);
  await expect(page.locator("main [role='alert']")).toContainText("Sync refused: this door link has expired");
  const refusedAgain = page.waitForResponse(
    (response) => response.url().includes("/api/gate/sync") && response.request().method() === "POST",
  );
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await refusedAgain;
  await expect(page.getByRole("heading", { name: "ALREADY SCANNED" })).toHaveCount(0);
  await expect(page.locator("main [role='alert']")).toContainText("Sync refused: this door link has expired");
  await expect.poll(async () => admittedCount(page)).toBe(0);
});

test("a rejected scan can be checked again instead of saying it was already admitted", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect.poll(async () => page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ scannedAt?: string; admitted?: boolean }>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    return scans.some((scan) => scan.admitted && (scan.scannedAt?.length ?? 0) > 10);
  })).toBe(true);
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<{ scannedAt?: string }>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    const rewritten = scans.map((scan) => ({ ...scan, scannedAt: "2000-01-01T00:00:00.000Z" }));
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction("kv", "readwrite");
      tx.objectStore("kv").put(rewritten, "scans");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.getByText(/1 rejected/)).toBeVisible();
  await page.reload();
  expect(await admittedCount(page)).toBe(0);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "ALREADY SCANNED" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByText("Synced.")).toBeVisible();
  expect(await admittedCount(page)).toBe(1);
});

test("an online scan waits for the server before showing green", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    const delayed = window as Window & { __syncAnswered?: boolean };
    delayed.__syncAnswered = false;
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/gate/sync")) {
        return new Promise((resolve, reject) => {
          window.setTimeout(() => {
            delayed.__syncAnswered = true;
            original(input, init).then(resolve, reject);
          }, 5_000);
        });
      }
      return original(input, init);
    };
  });
  await page.clock.install();
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "Checking..." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "VALID" })).toHaveCount(0);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await axe(page);
    await expect(page.getByRole("heading", { name: "Checking..." })).toBeVisible();
  }
  await page.clock.runFor(1_600);
  await expect(page.locator("main").getByRole("heading", { name: "VALID" })).toBeVisible();
  expect(await page.evaluate(() => (window as Window & { __syncAnswered?: boolean }).__syncAnswered)).toBe(false);
  await page.clock.runFor(4_000);
  await expect.poll(() => page.evaluate(() => (window as Window & { __syncAnswered?: boolean }).__syncAnswered)).toBe(true);
});

test("an offline scan shows the local result without a checking pause", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Checking..." })).toHaveCount(0);
});

async function openDoor(page: Page) {
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
}

async function ageNewestScan(page: Page) {
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("myticket-gate");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
    const scans = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const read = database.transaction("kv", "readonly").objectStore("kv").get("scans");
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result ?? []);
    });
    const rewritten = scans.map((scan, index) => (index === scans.length - 1 ? { ...scan, scannedAt: "2000-01-01T00:00:00.000Z" } : scan));
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction("kv", "readwrite");
      tx.objectStore("kv").put(rewritten, "scans");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
}

test("a mixed batch keeps the new guest's name on the green result", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const queued = await seed();
  const incoming = secondQr;
  await openDoor(page);
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(queued);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.locator("main [role='alert']")).toContainText("王伟");
  await ageNewestScan(page);
  await page.context().setOffline(false);
  const started = Date.now();
  await page.getByLabel("Ticket code").fill(incoming);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  const waited = Date.now() - started;
  expect(waited).toBeLessThan(1_500);
  await expect(page.locator("main [role='alert']")).toContainText("Ama Boateng");
  await expect(page.locator("main [role='alert']")).not.toContainText("王伟");
});

test("a mixed batch keeps the new guest's name when that scan is the rejected one", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const incoming = await seed();
  const queued = secondQr;
  await openDoor(page);
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(queued);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Ama Boateng");
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/gate/sync") && init && typeof init.body === "string") {
        const body = JSON.parse(init.body) as { scans: Array<Record<string, unknown>> };
        const scans = body.scans.map((scan, index) => (index === body.scans.length - 1 ? { ...scan, scannedAt: "2000-01-01T00:00:00.000Z" } : scan));
        return original(input, { ...init, body: JSON.stringify({ ...body, scans }) });
      }
      return original(input, init);
    };
  });
  await page.context().setOffline(false);
  await page.getByLabel("Ticket code").fill(incoming);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "REJECTED" })).toBeVisible();
  await expect(page.locator("main [role='alert']")).toContainText("王伟");
  await expect(page.locator("main [role='alert']")).not.toContainText("Ama Boateng");
});

test("an offline batch keeps the guest on screen when the server lists someone else last", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const first = await seed();
  const second = secondQr;
  await openDoor(page);
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(first);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("王伟");
  await page.getByLabel("Ticket code").fill(second);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Ama Boateng");
  await ageNewestScan(page);
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const response = await original(input, init);
      if (!url.includes("/api/gate/sync")) return response;
      const body = (await response.json()) as { scans?: unknown[] };
      if (Array.isArray(body.scans)) body.scans.reverse();
      return new Response(JSON.stringify(body), { status: response.status, headers: { "content-type": "application/json" } });
    };
  });
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.getByRole("heading", { name: "REJECTED" })).toBeVisible();
  await expect(page.locator("main [role='alert']")).toContainText("Ama Boateng");
  await expect(page.locator("main [role='alert']")).not.toContainText("王伟");
});

async function stubSync(page: Page, status: number | "network") {
  await page.evaluate((code) => {
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/gate/sync")) {
        if (code === "network") return Promise.reject(new TypeError("Failed to fetch"));
        return Promise.resolve(new Response(JSON.stringify({ ok: false, error: code === 401 ? "expired" : "unavailable" }), { status: code }));
      }
      return original(input, init);
    };
  }, status);
}

test("a server hiccup keeps the scan queued and says it will retry", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await stubSync(page, 503);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByText(/will retry/i)).toBeVisible();
  await page.reload();
  expect(await admittedCount(page)).toBe(1);
  await expect(page.getByRole("heading", { name: "REJECTED" })).toHaveCount(0);
});

test("a rate limit keeps the scan queued and says it will retry", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await stubSync(page, 429);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByText(/will retry/i)).toBeVisible();
  expect(await admittedCount(page)).toBe(1);
});

test("a request timeout keeps the scan queued and says it will retry", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await stubSync(page, 408);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByText(/will retry/i)).toBeVisible();
  await expect(page.locator("main [role='alert']")).not.toContainText("Sync refused");
  await page.reload();
  expect(await admittedCount(page)).toBe(1);
  await expect(page.getByRole("heading", { name: "REJECTED" })).toHaveCount(0);
});

test("a manual sync names a busy server when the phone is online", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await stubSync(page, 503);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.getByText("Still offline.")).toHaveCount(0);
  await expect(page.getByText("The server is busy. This scan will retry.")).toBeVisible();
  expect(await admittedCount(page)).toBe(1);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await axe(page);
  }
});

test("a manual sync says the phone is offline only when it is", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.getByText("Still offline. This scan will retry.")).toBeVisible();
  await expect(page.getByText("The server is busy")).toHaveCount(0);
  expect(await admittedCount(page)).toBe(1);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await axe(page);
  }
});

test("a dropped network keeps the scan queued and says it will retry", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await stubSync(page, "network");
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByText(/will retry/i)).toBeVisible();
  expect(await admittedCount(page)).toBe(1);
});

test("a real door refusal is final and is not queued for retry", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await stubSync(page, 401);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Sync refused: this door link has expired");
  await expect(page.getByText(/will retry/i)).toHaveCount(0);
  await page.reload();
  expect(await admittedCount(page)).toBe(0);
});

test("Checking does not flash Ready before a refusal", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await page.evaluate(() => {
    const headings: string[] = [];
    const record = () => headings.push(document.querySelector("main h1")?.textContent ?? "");
    record();
    const heading = document.querySelector("main h1");
    if (heading) new MutationObserver(record).observe(heading, { childList: true, characterData: true, subtree: true });
    (window as Window & { __headings?: string[] }).__headings = headings;
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/gate/sync")) {
        return Promise.resolve(new Response(JSON.stringify({ ok: false, error: "expired" }), { status: 401 }));
      }
      return original(input, init);
    };
  });
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "REJECTED" })).toBeVisible();
  const headings = await page.evaluate(() => (window as Window & { __headings?: string[] }).__headings ?? []);
  const checkingAt = headings.indexOf("Checking...");
  const rejectedAt = headings.indexOf("REJECTED");
  expect(checkingAt).toBeGreaterThanOrEqual(0);
  expect(rejectedAt).toBeGreaterThan(checkingAt);
  expect(headings.slice(checkingAt + 1, rejectedAt)).not.toContain("Ready");
});

test("an online scan announces the verdict once", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await page.evaluate(() => {
    const seen: string[] = [];
    const main = document.querySelector("main");
    let last = main?.querySelector("[role='alert']")?.textContent ?? "";
    const push = () => {
      const next = main?.querySelector("[role='alert']")?.textContent ?? "";
      if (next === last) return;
      last = next;
      if (next.trim()) seen.push(next);
    };
    if (main) new MutationObserver(push).observe(main, { childList: true, subtree: true, characterData: true });
    (window as Window & { __announced?: string[] }).__announced = seen;
  });
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  const announced = await page.evaluate(() => (window as Window & { __announced?: string[] }).__announced ?? []);
  expect(announced).toHaveLength(1);
  expect(announced[0]).toContain("Valid ticket");
  expect(announced[0]).not.toContain("Checking");
});

test("a failed save still leaves the local verdict", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await page.evaluate(() => {
    const storage = IDBObjectStore.prototype as IDBObjectStore & { put: IDBObjectStore["put"] };
    const original = storage.put;
    storage.put = function (value: unknown, key?: IDBValidKey) {
      if (key === "scans") {
        storage.put = original;
        throw new Error("disk full");
      }
      return original.call(this, value, key);
    };
  });
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Checking..." })).toHaveCount(0);
  await expect(page.locator("main [role='alert']")).toContainText("王伟");
});

test("a fast refusal names the guest", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await stubSync(page, 401);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Sync refused: this door link has expired");
  await expect(page.locator("main [role='alert']")).toContainText("王伟");
});

test("a refusal names a non-Latin guest without a double stop", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/gate/sync")) {
        return Promise.resolve(new Response("{}", { status: 400, headers: { "content-type": "application/json" } }));
      }
      return original(input, init);
    };
  });
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  const alert = page.locator("main [role='alert']");
  await expect(alert).toContainText("Sync refused. 王伟");
  await expect(alert).toContainText("Phone ending 8891");
  await expect(alert).not.toContainText("..");
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await axe(page);
  }
});

test("the sync count is a polite status", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await openDoor(page);
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await ageNewestScan(page);
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sync" }).click();
  await expect(page.locator("[role='status'][aria-live='polite']")).toContainText("1 rejected");
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await axe(page);
  }
});

test("a door verdict does not combine status with assertive", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the phone check runs on WebKit");
  test.setTimeout(120_000);
  const qr = await seed();
  await page.goto(`/gate/${doorToken}`);
  await page.getByLabel("Door code").fill(doorCode);
  await page.getByRole("button", { name: "Open this door" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByLabel("Ticket code").fill(qr);
  await page.getByRole("button", { name: "Check ticket" }).click();
  await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
  await expect(page.locator("[role='status'][aria-live='assertive']")).toHaveCount(0);
  await expect(page.locator("main [role='alert']")).toContainText("Valid ticket");
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await axe(page);
  }
});
