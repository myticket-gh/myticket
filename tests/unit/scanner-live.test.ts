import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { installHostedPgcrypto } from "../helpers/hosted-pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as syncPost } from "@/app/api/gate/sync/route";
import { proofCanonical, scanProof, verifySyncScan, type VerifiedScan } from "@/lib/scanner/server-scan";
import { bytesToBase64Url } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";

const proofKey = "test-gate-proof-key";

/**
 * Gate pack, staff link, and scan sync against local Postgres as service_role.
 * This database is only for the scanner. It is not the checkout or ticket database.
 */
const databaseUrl = "postgresql://postgres@127.0.0.1:5432/myticket_slice3";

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
    await admin.unsafe("create database myticket_slice3").catch(() => undefined);
    return true;
  } catch {
    return false;
  } finally {
    await admin.end({ timeout: 1 }).catch(() => undefined);
  }
}

const ready = await reachable();

describe.skipIf(!ready)("scanner database", () => {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });

  beforeAll(async () => {
    await resetAndMigrate(sql);
  }, 60_000);

  afterAll(async () => {
    await sql.end({ timeout: 1 }).catch(() => undefined);
  });

  async function asService<T>(query: string, values: unknown[] = [], withProof = false): Promise<T> {
    const rows = await sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      if (withProof) await tx.unsafe(`select set_config('myticket.gate_proof_key', $1, true)`, [proofKey]);
      return tx.unsafe(query, values as never[]);
    });
    return rows as T;
  }

  async function verifiedBody(scans: VerifiedScan[], deviceHash: string) {
    return {
      deviceHash,
      scans: scans.map((scan) => ({
        clientScanId: scan.clientScanId,
        token: scan.token,
        method: scan.method,
        scannedAt: scan.scannedAt,
        signatureOk: scan.signatureOk,
        countsAsQr: scan.countsAsQr,
        proof: scan.proof,
        reason: scan.reason,
      })),
    };
  }

  it("builds a pack from ticket columns and never returns the secret phone or ciphertext", async () => {
    await sql.unsafe(`
      insert into auth.users (id) values ('cccccccc-cccc-cccc-cccc-ccccccccccc3');
      delete from public.profiles where user_id = 'cccccccc-cccc-cccc-cccc-ccccccccccc3';
      insert into public.profiles (id, user_id, display_name, role)
      values ('33333333-3333-3333-3333-333333333333', 'cccccccc-cccc-cccc-cccc-ccccccccccc3', 'Owner', 'organiser');
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'gate-org', 'Gate');
      insert into public.organizer_members (organizer_id, profile_id, role)
      values ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'owner');
      insert into public.events (id, organizer_id, title, slug, status, ends_at)
      values ('a1111111-1111-4111-8111-111111111111', '44444444-4444-4444-4444-444444444444', 'Highlife', 'highlife', 'published', now() + interval '2 days');
    `);
    await sql.unsafe(`
      insert into public.orders (id, organizer_id, event_id, status, buyer_phone, buyer_name)
      values ('88888888-8888-8888-8888-888888888888', '44444444-4444-4444-4444-444444444444', 'a1111111-1111-4111-8111-111111111111', 'paid', '+233241110142', 'Ama Mensah')
    `);
    await asService(`
      insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr, backup_code_hash)
      values (
        '12121212-1212-4121-8121-121212121212',
        '88888888-8888-8888-8888-888888888888',
        'a1111111-1111-4111-8111-111111111111',
        'public-token-value',
        'public-key-value',
        'Ama Mensah',
        0,
        false,
        'backup-hash'
      );
      insert into public.ticket_secrets (ticket_id, private_key_ciphertext, backup_ciphertext, key_id)
      values ('12121212-1212-4121-8121-121212121212', 'private-cipher', 'backup-cipher', 'wrapping-key');
      select public.create_gate_link(
        '33333333-3333-3333-3333-333333333333'::uuid,
        'a1111111-1111-4111-8111-111111111111'::uuid,
        'Door 1',
        'token-hash-value1',
        'code-hash-value1',
        now() + interval '15 minutes',
        now() + interval '3 days'
      );
    `);
    const redeemed = await asService<Array<{ result: { ok?: boolean; error?: string } }>>(
      `select public.redeem_gate_link('token-hash-value1', 'code-hash-value1', 'device-hash-value1', 'session-hash-value1') as result`,
    );
    expect(redeemed[0]?.result.ok).toBe(true);
    const packed = await asService<Array<{ result: unknown }>>(`select public.gate_pack('session-hash-value1', 'device-hash-value1') as result`);
    const dumped = JSON.stringify(packed[0]?.result);
    expect(dumped).toContain("public-key-value");
    expect(dumped).toContain("0142");
    expect(dumped).not.toContain("+233");
    expect(dumped).not.toContain("24111");
    expect(dumped).not.toContain("private-cipher");
    expect(dumped).not.toContain("backup-cipher");
    expect(dumped).not.toContain("wrapping-key");
    expect(dumped).not.toContain("ticket_secrets");
  });

  it("keeps one admission when the same signed ticket is uploaded twice and from two phones", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const now = Date.now();
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(now / 30_000), 0);
    await sql.unsafe(
      `update public.tickets set public_token = $1, public_key = $2 where id = '12121212-1212-4121-8121-121212121212'`,
      [token, bytesToBase64Url(keys.publicKey)],
    );
    await sql.unsafe(`
      update public.gate_link_secrets
         set redeemed_at = now() - interval '1 hour'
       where session_hash = 'session-hash-value1'
    `);
    const ticket = {
      token,
      publicKey: bytesToBase64Url(keys.publicKey),
      revocation: 0,
      fixedQr: false,
      voided: false,
      eventId: "a1111111-1111-4111-8111-111111111111",
      backupCodeHash: "backup-hash",
    };
    const later = await verifySyncScan({
      scan: { clientScanId: "phone-b", token, method: "qr", scannedAt: new Date(now - 5_000).toISOString(), qr, verdict: "valid" },
      ticket,
      eventId: ticket.eventId,
      serverNowMs: now,
      proofKey,
    });
    const body = await verifiedBody([later], "device-hash-value1");
    const first = await asService<Array<{ result: { ok?: boolean; scans?: Array<{ clientScanId: string; admitted: boolean; conflict: boolean }> } }>>(
      `select public.sync_gate_scans('session-hash-value1', $1::jsonb) as result`,
      [body],
      true,
    );
    expect(later.signatureOk).toBe(true);
    expect(first[0]?.result.ok).toBe(true);
    expect(first[0]?.result.scans?.[0]?.admitted).toBe(true);
    const again = await asService<Array<{ result: { scans?: Array<{ admitted: boolean }> } }>>(
      `select public.sync_gate_scans('session-hash-value1', $1::jsonb) as result`,
      [body],
      true,
    );
    expect(again[0]?.result.scans).toHaveLength(1);
    const earlier = await verifySyncScan({
      scan: { clientScanId: "phone-a", token, method: "qr", scannedAt: new Date(now - 20_000).toISOString(), qr },
      ticket,
      eventId: ticket.eventId,
      serverNowMs: now,
      proofKey,
    });
    await sql.unsafe(`
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('13131313-1313-4131-8131-131313131313', 'a1111111-1111-4111-8111-111111111111', 'Door 2', now() + interval '3 days');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash, redeemed_at)
      values ('13131313-1313-4131-8131-131313131313', 'token-hash-value2', 'session-hash-value2', 'device-hash-value2', now() - interval '1 hour');
    `);
    const second = await asService<Array<{ result: { scans?: Array<{ clientScanId: string; admitted: boolean; conflict: boolean }> } }>>(
      `select public.sync_gate_scans('session-hash-value2', $1::jsonb) as result`,
      [await verifiedBody([earlier], "device-hash-value2")],
      true,
    );
    expect(second[0]?.result.scans?.[0]?.admitted).toBe(true);
    expect(second[0]?.result.scans?.[0]?.conflict).toBe(false);
    const [winner] = await sql<{ client_scan_id: string; counts_as_qr: boolean }[]>`
      select client_scan_id, counts_as_qr from public.ticket_scans where admitted
    `;
    expect(winner?.client_scan_id).toBe("phone-a");
    expect(winner?.counts_as_qr).toBe(true);
    const [flagged] = await sql<{ conflict: boolean; counts_as_qr: boolean }[]>`
      select conflict, counts_as_qr from public.ticket_scans where client_scan_id = 'phone-b'
    `;
    expect(flagged?.conflict).toBe(true);
    expect(flagged?.counts_as_qr).toBe(false);
  });

  it("does not let a forged unsigned scan dated 2000-01-01 become the admission", async () => {
    await asService(`
      insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr, backup_code_hash)
      values (
        '14141414-1414-4141-8141-141414141414',
        '88888888-8888-8888-8888-888888888888',
        'a1111111-1111-4111-8111-111111111111',
        'forged-token-value',
        'forged-public-key',
        'Kojo Mensah',
        0,
        false,
        'backup-hash'
      );
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('15151515-1515-4151-8151-151515151515', 'a1111111-1111-4111-8111-111111111111', 'Door forged', now() + interval '1 day');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('15151515-1515-4151-8151-151515151515', 'token-hash-forged', 'session-hash-forged', 'device-hash-forged');
    `);
    const forged = {
      deviceHash: "device-hash-forged",
      scans: [
        {
          clientScanId: "forged-ancient",
          token: "forged-token-value",
          method: "qr",
          verdict: "valid",
          scannedAt: "2000-01-01T00:00:00.000Z",
        },
      ],
    };
    await asService(`select public.sync_gate_scans('session-hash-forged', $1::jsonb)`, [forged]);
    const [row] = await sql<{ admitted: boolean | null }[]>`
      select admitted from public.ticket_scans where client_scan_id = 'forged-ancient'
    `;
    expect(row?.admitted ?? false).toBe(false);
    const [winner] = await sql<{ client_scan_id: string }[]>`
      select client_scan_id from public.ticket_scans
      where ticket_id = '14141414-1414-4141-8141-141414141414' and admitted
    `;
    expect(winner).toBeUndefined();
  });

  it("never admits a voided ticket", async () => {
    await asService(`
      insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr, backup_code_hash, voided_at)
      values (
        '16161616-1616-4161-8161-161616161616',
        '88888888-8888-8888-8888-888888888888',
        'a1111111-1111-4111-8111-111111111111',
        'voided-token-value',
        'voided-public-key',
        'Voided Guest',
        0,
        false,
        'backup-hash',
        now()
      );
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('17171717-1717-4171-8171-171717171717', 'a1111111-1111-4111-8111-111111111111', 'Door void', now() + interval '1 day');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('17171717-1717-4171-8171-171717171717', 'token-hash-void', 'session-hash-void', 'device-hash-void');
    `);
    const claimed = {
      deviceHash: "device-hash-void",
      scans: [
        {
          clientScanId: "voided-claim",
          token: "voided-token-value",
          method: "qr",
          verdict: "valid",
          scannedAt: new Date().toISOString(),
        },
      ],
    };
    await asService(`select public.sync_gate_scans('session-hash-void', $1::jsonb)`, [claimed]);
    const [row] = await sql<{ admitted: boolean | null }[]>`
      select admitted from public.ticket_scans where client_scan_id = 'voided-claim'
    `;
    expect(row?.admitted ?? false).toBe(false);
    const scannedAt = new Date().toISOString();
    const canonical = proofCanonical({
      clientScanId: "voided-proof",
      token: "voided-token-value",
      method: "qr",
      signatureOk: true,
      scannedAt,
      countsAsQr: true,
    });
    await asService(
      `select public.sync_gate_scans('session-hash-void', $1::jsonb)`,
      [
        {
          deviceHash: "device-hash-void",
          scans: [
            {
              clientScanId: "voided-proof",
              token: "voided-token-value",
              method: "qr",
              signatureOk: true,
              countsAsQr: true,
              scannedAt,
              proof: scanProof(proofKey, canonical),
            },
          ],
        },
      ],
      true,
    );
    const [proven] = await sql<{ admitted: boolean | null }[]>`
      select admitted from public.ticket_scans where client_scan_id = 'voided-proof'
    `;
    expect(proven?.admitted ?? false).toBe(false);
  });

  it("does not count a qr scan without a valid signature toward counts_as_qr", async () => {
    await asService(`
      insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr, backup_code_hash)
      values (
        '18181818-1818-4181-8181-181818181818',
        '88888888-8888-8888-8888-888888888888',
        'a1111111-1111-4111-8111-111111111111',
        'unsigned-token-value',
        'unsigned-public-key',
        'Unsigned Guest',
        0,
        false,
        'backup-hash'
      );
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('19191919-1919-4191-8191-191919191919', 'a1111111-1111-4111-8111-111111111111', 'Door unsigned', now() + interval '1 day');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('19191919-1919-4191-8191-191919191919', 'token-hash-unsigned', 'session-hash-unsigned', 'device-hash-unsigned');
    `);
    const claimed = {
      deviceHash: "device-hash-unsigned",
      scans: [
        {
          clientScanId: "unsigned-qr",
          token: "unsigned-token-value",
          method: "qr",
          verdict: "valid",
          scannedAt: new Date().toISOString(),
        },
      ],
    };
    await asService(`select public.sync_gate_scans('session-hash-unsigned', $1::jsonb)`, [claimed]);
    const [row] = await sql<{ counts_as_qr: boolean }[]>`
      select counts_as_qr from public.ticket_scans where client_scan_id = 'unsigned-qr'
    `;
    expect(row?.counts_as_qr).toBe(false);
  });

  it("does not admit a backup scan the phone merely claims is valid", async () => {
    await asService(`
      insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr, backup_code_hash)
      values (
        '1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a',
        '88888888-8888-8888-8888-888888888888',
        'a1111111-1111-4111-8111-111111111111',
        'backup-token-value',
        'backup-public-key',
        'Backup Guest',
        0,
        false,
        'backup-hash'
      );
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('1b1b1b1b-1b1b-41b1-81b1-1b1b1b1b1b1b', 'a1111111-1111-4111-8111-111111111111', 'Door backup', now() + interval '1 day');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('1b1b1b1b-1b1b-41b1-81b1-1b1b1b1b1b1b', 'token-hash-backup', 'session-hash-backup', 'device-hash-backup');
    `);
    const claimed = {
      deviceHash: "device-hash-backup",
      scans: [
        {
          clientScanId: "claimed-backup",
          token: "backup-token-value",
          method: "backup",
          verdict: "valid",
          scannedAt: new Date().toISOString(),
        },
      ],
    };
    await asService(`select public.sync_gate_scans('session-hash-backup', $1::jsonb)`, [claimed]);
    const [row] = await sql<{ admitted: boolean | null }[]>`
      select admitted from public.ticket_scans where client_scan_id = 'claimed-backup'
    `;
    expect(row?.admitted ?? false).toBe(false);
  });

  it("rejects a sync from a device that is not bound to the link", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const now = Date.now();
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(now / 30_000), 0);
    await asService(
      `insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr)
       values ('1c1c1c1c-1c1c-41c1-81c1-1c1c1c1c1c1c', '88888888-8888-8888-8888-888888888888', 'a1111111-1111-4111-8111-111111111111', $1, $2, 'Device Guest', 0, false)`,
      [token, bytesToBase64Url(keys.publicKey)],
    );
    await asService(`
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('1d1d1d1d-1d1d-41d1-81d1-1d1d1d1d1d1d', 'a1111111-1111-4111-8111-111111111111', 'Bound door', now() + interval '1 day');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('1d1d1d1d-1d1d-41d1-81d1-1d1d1d1d1d1d', 'token-hash-bound', 'session-hash-bound', 'device-hash-bound');
    `);
    const scan = await verifySyncScan({
      scan: { clientScanId: "wrong-device-scan", token, method: "qr", scannedAt: new Date(now).toISOString(), qr },
      ticket: {
        token,
        publicKey: bytesToBase64Url(keys.publicKey),
        revocation: 0,
        fixedQr: false,
        voided: false,
        eventId: "a1111111-1111-4111-8111-111111111111",
        backupCodeHash: "",
      },
      eventId: "a1111111-1111-4111-8111-111111111111",
      serverNowMs: now,
      proofKey,
    });
    const synced = await asService<Array<{ result: { ok?: boolean } }>>(
      `select public.sync_gate_scans('session-hash-bound', $1::jsonb) as result`,
      [await verifiedBody([scan], "someone-elses-phone")],
      true,
    );
    expect(synced[0]?.result.ok).toBe(false);
    const [row] = await sql<{ admitted: boolean | null }[]>`
      select admitted from public.ticket_scans where client_scan_id = 'wrong-device-scan'
    `;
    expect(row?.admitted ?? false).toBe(false);
    const wrongPack = await asService<Array<{ result: { ok?: boolean } }>>(
      `select public.gate_pack('session-hash-bound', 'someone-elses-phone') as result`,
    );
    expect(wrongPack[0]?.result.ok).toBe(false);
    const rightPack = await asService<Array<{ result: { ok?: boolean } }>>(
      `select public.gate_pack('session-hash-bound', 'device-hash-bound') as result`,
    );
    expect(rightPack[0]?.result.ok).toBe(true);
  });

  it("caps a null link expiry at the event end plus 24 hours and rejects sync after that", async () => {
    await asService(`
      insert into public.events (id, organizer_id, title, slug, status, ends_at)
      values ('b2222222-2222-4222-8222-222222222222', '44444444-4444-4444-4444-444444444444', 'Ended', 'ended-night', 'draft', now() - interval '48 hours');
      select public.create_gate_link(
        '33333333-3333-3333-3333-333333333333'::uuid,
        'b2222222-2222-4222-8222-222222222222'::uuid,
        'Late door',
        'token-hash-ended',
        'code-hash-ended',
        now() + interval '15 minutes',
        null
      );
    `);
    const [link] = await sql<{ expires_at: Date | null; ends_at: Date }[]>`
      select link.expires_at, event.ends_at
      from public.gate_links as link
      join public.events as event on event.id = link.event_id
      where link.label = 'Late door'
    `;
    expect(link?.expires_at).not.toBeNull();
    expect(link!.expires_at!.getTime()).toBeLessThanOrEqual(link!.ends_at.getTime() + 24 * 60 * 60 * 1000);
    await sql.unsafe(`
      update public.gate_link_secrets
         set session_hash = 'session-hash-ended', device_hash = 'device-hash-ended', code_hash = null
       where token_hash = 'token-hash-ended'
    `);
    const synced = await asService<Array<{ result: { ok?: boolean } }>>(
      `select public.sync_gate_scans('session-hash-ended', '{"scans":[]}'::jsonb) as result`,
    );
    expect(synced[0]?.result.ok).toBe(false);
    const packed = await asService<Array<{ result: { ok?: boolean } }>>(
      `select public.gate_pack('session-hash-ended') as result`,
    );
    expect(packed[0]?.result.ok).toBe(false);
  });

  it("refuses the pack after the link is revoked and hides secrets from anon", async () => {
    await asService(`
      select public.revoke_gate_link(
        '33333333-3333-3333-3333-333333333333'::uuid,
        (select gate_link_id from public.gate_link_secrets where session_hash = 'session-hash-value1')
      )
    `);
    const packed = await asService<Array<{ result: { ok?: boolean; error?: string } }>>(
      `select public.gate_pack('session-hash-value1', 'device-hash-value1') as result`,
    );
    expect(packed[0]?.result.ok).toBe(false);
    await expect(
      sql.begin(async (tx) => {
        await tx.unsafe("set local role anon");
        return tx.unsafe("select * from public.gate_link_secrets");
      }),
    ).rejects.toThrow(/permission denied|42501/i);
  });

  it("keeps a rotating scan from 18:00 when the server receives it at 21:00", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const scannedAt = Date.UTC(2026, 11, 1, 18, 0, 0);
    const serverNow = Date.UTC(2026, 11, 1, 21, 0, 0);
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(scannedAt / 30_000), 0);
    await asService(
      `insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr)
       values ('1e1e1e1e-1e1e-41e1-81e1-1e1e1e1e1e1e', '88888888-8888-8888-8888-888888888888', 'a1111111-1111-4111-8111-111111111111', $1, $2, 'Evening Guest', 0, false)`,
      [token, bytesToBase64Url(keys.publicKey)],
    );
    await asService(`
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('1f1f1f1f-1f1f-41f1-81f1-1f1f1f1f1f1f', 'a1111111-1111-4111-8111-111111111111', 'Evening door', now() + interval '2 days');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('1f1f1f1f-1f1f-41f1-81f1-1f1f1f1f1f1f', 'token-hash-evening', 'session-hash-evening', 'device-hash-evening');
    `);
    const scan = await verifySyncScan({
      scan: { clientScanId: "evening-scan", token, method: "qr", scannedAt: new Date(scannedAt).toISOString(), qr },
      ticket: {
        token,
        publicKey: bytesToBase64Url(keys.publicKey),
        revocation: 0,
        fixedQr: false,
        voided: false,
        eventId: "a1111111-1111-4111-8111-111111111111",
        backupCodeHash: "",
      },
      eventId: "a1111111-1111-4111-8111-111111111111",
      serverNowMs: serverNow,
      proofKey,
      redeemedAtMs: Date.UTC(2026, 11, 1, 17, 0, 0),
      eventStartsAtMs: Date.UTC(2026, 11, 1, 16, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 12, 4, 23, 0, 0),
    });
    await asService(
      `select public.sync_gate_scans('session-hash-evening', $1::jsonb) as result`,
      [await verifiedBody([scan], "device-hash-evening")],
      true,
    );
    const [row] = await sql<{ admitted: boolean | null; scanned_at: Date | null }[]>`
      select admitted, scanned_at from public.ticket_scans where client_scan_id = 'evening-scan'
    `;
    expect(row?.admitted).toBe(true);
    expect(row?.scanned_at?.toISOString()).toBe(new Date(scannedAt).toISOString());
  });

  it("lets the earlier offline scan win even when the later phone syncs first and picks the smaller id", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const atSix = Date.UTC(2026, 11, 1, 18, 0, 0);
    const atSixOhFive = Date.UTC(2026, 11, 1, 18, 5, 0);
    const serverNow = Date.UTC(2026, 11, 1, 21, 0, 0);
    const qrAtSix = signWindow(keys.privateKey, tokenBytes, Math.floor(atSix / 30_000), 0);
    const qrAtSixOhFive = signWindow(keys.privateKey, tokenBytes, Math.floor(atSixOhFive / 30_000), 0);
    await asService(
      `insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr)
       values ('2a2a2a2a-2a2a-42a2-82a2-2a2a2a2a2a2a', '88888888-8888-8888-8888-888888888888', 'a1111111-1111-4111-8111-111111111111', $1, $2, 'Two Phone Guest', 0, false)`,
      [token, bytesToBase64Url(keys.publicKey)],
    );
    await asService(`
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('2b2b2b2b-2b2b-42b2-82b2-2b2b2b2b2b2b', 'a1111111-1111-4111-8111-111111111111', 'Phone A', now() + interval '2 days');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('2b2b2b2b-2b2b-42b2-82b2-2b2b2b2b2b2b', 'token-hash-phone-a', 'session-hash-phone-a', 'device-hash-phone-a');
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('2c2c2c2c-2c2c-42c2-82c2-2c2c2c2c2c2c', 'a1111111-1111-4111-8111-111111111111', 'Phone B', now() + interval '2 days');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('2c2c2c2c-2c2c-42c2-82c2-2c2c2c2c2c2c', 'token-hash-phone-b', 'session-hash-phone-b', 'device-hash-phone-b');
    `);
    const ticketRow = {
      token,
      publicKey: bytesToBase64Url(keys.publicKey),
      revocation: 0,
      fixedQr: false,
      voided: false,
      eventId: "a1111111-1111-4111-8111-111111111111",
      backupCodeHash: "",
    };
    const bounds = {
      eventId: ticketRow.eventId,
      serverNowMs: serverNow,
      proofKey,
      redeemedAtMs: Date.UTC(2026, 11, 1, 17, 0, 0),
      eventStartsAtMs: Date.UTC(2026, 11, 1, 16, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 12, 4, 23, 0, 0),
    };
    const phoneB = await verifySyncScan({
      scan: { clientScanId: "aaa-later-phone", token, method: "qr", scannedAt: new Date(atSixOhFive).toISOString(), qr: qrAtSixOhFive },
      ticket: ticketRow,
      ...bounds,
    });
    const phoneA = await verifySyncScan({
      scan: { clientScanId: "zzz-earlier-phone", token, method: "qr", scannedAt: new Date(atSix).toISOString(), qr: qrAtSix },
      ticket: ticketRow,
      ...bounds,
    });
    await asService(
      `select public.sync_gate_scans('session-hash-phone-b', $1::jsonb)`,
      [await verifiedBody([phoneB], "device-hash-phone-b")],
      true,
    );
    await asService(
      `select public.sync_gate_scans('session-hash-phone-a', $1::jsonb)`,
      [await verifiedBody([phoneA], "device-hash-phone-a")],
      true,
    );
    const [winner] = await sql<{ client_scan_id: string; scanned_at: Date | null }[]>`
      select client_scan_id, scanned_at from public.ticket_scans where ticket_id = '2a2a2a2a-2a2a-42a2-82a2-2a2a2a2a2a2a' and admitted
    `;
    expect(winner?.client_scan_id).toBe("zzz-earlier-phone");
    expect(winner?.scanned_at?.toISOString()).toBe(new Date(atSix).toISOString());
  });

  it("breaks a tied scan time by server receive order, not by the id the phone picked", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const now = Date.now();
    const scannedAt = new Date(now - 10_000).toISOString();
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor((now - 10_000) / 30_000), 0);
    await asService(
      `insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr)
       values ('2d2d2d2d-2d2d-42d2-82d2-2d2d2d2d2d2d', '88888888-8888-8888-8888-888888888888', 'a1111111-1111-4111-8111-111111111111', $1, $2, 'Tie Guest', 0, false)`,
      [token, bytesToBase64Url(keys.publicKey)],
    );
    await asService(`
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('2e2e2e2e-2e2e-42e2-82e2-2e2e2e2e2e2e', 'a1111111-1111-4111-8111-111111111111', 'Tie door', now() + interval '2 days');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('2e2e2e2e-2e2e-42e2-82e2-2e2e2e2e2e2e', 'token-hash-tie', 'session-hash-tie', 'device-hash-tie');
    `);
    const ticketRow = {
      token,
      publicKey: bytesToBase64Url(keys.publicKey),
      revocation: 0,
      fixedQr: false,
      voided: false,
      eventId: "a1111111-1111-4111-8111-111111111111",
      backupCodeHash: "",
    };
    const firstReceived = await verifySyncScan({
      scan: { clientScanId: "zzz-first-received", token, method: "qr", scannedAt, qr },
      ticket: ticketRow,
      eventId: ticketRow.eventId,
      serverNowMs: now,
      proofKey,
    });
    const laterReceived = await verifySyncScan({
      scan: { clientScanId: "aaa-later-received", token, method: "qr", scannedAt, qr },
      ticket: ticketRow,
      eventId: ticketRow.eventId,
      serverNowMs: now,
      proofKey,
    });
    await asService(
      `select public.sync_gate_scans('session-hash-tie', $1::jsonb)`,
      [await verifiedBody([firstReceived], "device-hash-tie")],
      true,
    );
    await asService(
      `select public.sync_gate_scans('session-hash-tie', $1::jsonb)`,
      [await verifiedBody([laterReceived], "device-hash-tie")],
      true,
    );
    const [winner] = await sql<{ client_scan_id: string }[]>`
      select client_scan_id from public.ticket_scans where ticket_id = '2d2d2d2d-2d2d-42d2-82d2-2d2d2d2d2d2d' and admitted
    `;
    expect(winner?.client_scan_id).toBe("zzz-first-received");
  });

  it("rejects a sync when the link expiry is empty and the event ended more than a day ago", async () => {
    await asService(`
      insert into public.events (id, organizer_id, title, slug, status, ends_at)
      values ('d4444444-4444-4444-8444-444444444444', '44444444-4444-4444-4444-444444444444', 'Cleared night', 'cleared-night', 'draft', now() + interval '2 days');
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('d5555555-5555-4555-8555-555555555555', 'd4444444-4444-4444-8444-444444444444', 'Cleared door', now() + interval '2 days');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash)
      values ('d5555555-5555-4555-8555-555555555555', 'token-hash-cleared', 'session-hash-cleared', 'device-hash-cleared');
      update public.gate_links set expires_at = null where id = 'd5555555-5555-4555-8555-555555555555';
      update public.events set ends_at = now() - interval '48 hours' where id = 'd4444444-4444-4444-8444-444444444444';
    `);
    const [row] = await asService<Array<{ result: { ok?: boolean } }>>(
      `select public.sync_gate_scans('session-hash-cleared', $1::jsonb) as result`,
      [{ deviceHash: "device-hash-cleared", scans: [] }],
      true,
    );
    expect(row?.result.ok).toBe(false);
  });

  it("accepts a valid scan proof and rejects a bad one", async () => {
    await sql.unsafe(`
      insert into auth.users (id) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee9');
      delete from public.profiles where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee9';
      insert into public.profiles (id, user_id, display_name, role)
      values ('e5555555-5555-4555-8555-555555555555', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee9', 'Proof owner', 'organiser');
      insert into public.organizers (id, owner_profile_id, slug, display_name)
      values ('e6666666-6666-4666-8666-666666666666', 'e5555555-5555-4555-8555-555555555555', 'proof-org', 'Proof');
      insert into public.events (id, organizer_id, title, slug, status, ends_at)
      values ('e1111111-1111-4111-8111-111111111111', 'e6666666-6666-4666-8666-666666666666', 'Proof night', 'proof-night', 'published', now() + interval '2 days');
      insert into public.orders (id, organizer_id, event_id, status, buyer_phone, buyer_name)
      values ('e2222222-2222-4222-8222-222222222222', 'e6666666-6666-4666-8666-666666666666', 'e1111111-1111-4111-8111-111111111111', 'paid', '+233240000099', 'Kojo Proof');
      insert into public.tickets (id, order_id, event_id, public_token, public_key, holder_name, revocation, fixed_qr, backup_code_hash)
      values (
        'e3333333-3333-4333-8333-333333333333',
        'e2222222-2222-4222-8222-222222222222',
        'e1111111-1111-4111-8111-111111111111',
        'proof-token-value1',
        'proof-public-key',
        'Kojo Proof',
        0,
        false,
        'backup-hash'
      );
      insert into public.gate_links (id, event_id, label, expires_at)
      values ('e4444444-4444-4444-8444-444444444444', 'e1111111-1111-4111-8111-111111111111', 'Proof door', now() + interval '2 days');
      insert into public.gate_link_secrets (gate_link_id, token_hash, session_hash, device_hash, redeemed_at)
      values (
        'e4444444-4444-4444-8444-444444444444',
        'token-hash-proof',
        'session-hash-proof',
        'device-hash-proof',
        now() - interval '1 hour'
      );
    `);
    const scannedAt = new Date().toISOString();
    const good = proofCanonical({
      clientScanId: "proof-good",
      token: "proof-token-value1",
      method: "name",
      signatureOk: false,
      scannedAt,
      countsAsQr: false,
    });
    const [row] = await asService<
      Array<{ result: { ok?: boolean; error?: string; scans?: Array<{ clientScanId: string; admitted: boolean; verdict: string }> } }>
    >(
      `select public.sync_gate_scans('session-hash-proof', $1::jsonb, $2) as result`,
      [
        {
          deviceHash: "device-hash-proof",
          scans: [
            {
              clientScanId: "proof-good",
              token: "proof-token-value1",
              method: "name",
              scannedAt,
              signatureOk: false,
              countsAsQr: false,
              proof: scanProof(proofKey, good),
            },
            {
              clientScanId: "proof-bad",
              token: "proof-token-value1",
              method: "name",
              scannedAt,
              signatureOk: false,
              countsAsQr: false,
              proof: "00".repeat(32),
            },
          ],
        },
        proofKey,
      ],
    );
    expect(row?.result.ok, JSON.stringify(row?.result)).toBe(true);
    const scans = row?.result.scans ?? [];
    expect(scans.find((scan) => scan.clientScanId === "proof-good")).toMatchObject({ admitted: true, verdict: "valid" });
    expect(scans.find((scan) => scan.clientScanId === "proof-bad")).toMatchObject({ admitted: false, verdict: "invalid" });
  });

  it("tells the phone how many scans were rejected", async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.ENVIRONMENT = "local";
    process.env.GATE_SYNC_KEY = proofKey;
    const response = await syncPost(
      new Request("http://127.0.0.1/api/gate/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionHash: "session-hash-evening",
          deviceHash: "device-hash-evening",
          scans: [
            {
              clientScanId: "route-ancient",
              token: "evening-missing",
              method: "qr",
              scannedAt: "2000-01-01T00:00:00.000Z",
              qr: "not-a-real-code",
            },
          ],
        }),
      }),
    );
    const body = (await response.json()) as { rejected?: number; scans?: Array<{ reason?: string }> };
    expect(response.status).toBe(200);
    expect(body.rejected).toBe(1);
    expect(body.scans?.[0]?.reason).toBeTruthy();
  });
});
