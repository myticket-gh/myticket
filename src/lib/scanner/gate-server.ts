import postgres from "postgres";

import { bytesToBase64Url } from "@/lib/tickets/codec";
import { rpcDynamic } from "@/lib/supabase/rpc-dynamic";
import { createServiceClient } from "@/lib/supabase/server";

import { packFromRows, type GatePack } from "./pack";
import { verifySyncScan, type IncomingScan, type ServerTicket } from "./server-scan";

type Sql = postgres.Sql;

function localSql(): Sql | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }
  if (host !== "127.0.0.1" && host !== "localhost") return null;
  const holder = globalThis as typeof globalThis & { __myticketGateSql?: Sql };
  if (!holder.__myticketGateSql) holder.__myticketGateSql = postgres(url, { max: 1, onnotice: () => undefined });
  return holder.__myticketGateSql;
}

export function gateProofKey(): string {
  const configured = process.env.GATE_SYNC_KEY?.trim() ?? "";
  if (configured.length >= 16) return configured;
  const env = process.env.APP_ENV || process.env.ENVIRONMENT;
  if (env === "local") return "local-gate-proof-key-01";
  throw new Error("gate_proof_key_missing");
}

export async function hashGateValue(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToBase64Url(new Uint8Array(digest));
}

async function asGate<T>(query: string, values: unknown[] = []): Promise<T> {
  const db = localSql();
  if (!db) throw new Error("gate_db_unconfigured");
  const rows = await db.begin(async (tx) => {
    await tx.unsafe("set local role service_role");
    return tx.unsafe(query, values as never[]);
  });
  return rows as T;
}

async function rpc<T>(name: string, args: Record<string, unknown>, query: string, values: unknown[]): Promise<T> {
  if (localSql()) {
    const rows = await asGate<Array<{ result: T }>>(query, values);
    return rows[0]?.result as T;
  }
  const supabase = createServiceClient();
  if (!supabase) throw new Error("gate_db_unconfigured");
  const { data, error } = await rpcDynamic(supabase, name, args);
  if (error) throw new Error("gate_db_unconfigured");
  return data as T;
}

type RedeemRow = { ok?: boolean; event_id?: string; ends_at?: string; unlock_generation?: number };
type PackRow = {
  ok?: boolean;
  error?: string;
  eventId?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  redeemedAt?: string | null;
  tickets?: Array<Record<string, unknown>>;
};

type StoredScanRow = {
  clientScanId?: string;
  admitted?: boolean;
  conflict?: boolean;
  verdict?: string;
  reason?: string;
  scannedAt?: string | null;
};

function clockMillis(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toTicket(row: Record<string, unknown>, eventId: string): ServerTicket {
  return {
    token: String(row.public_token ?? ""),
    publicKey: String(row.public_key ?? ""),
    revocation: Number(row.revocation ?? 0),
    fixedQr: row.fixed_qr === true,
    voided: row.voided_at != null,
    eventId,
    backupCodeHash: String(row.backup_code_hash ?? ""),
  };
}

export async function redeemStaffLink(input: { token: string; code: string; deviceHash: string }): Promise<
  { ok: true; sessionHash: string; pack: GatePack } | { ok: false }
> {
  if (!/^\d{6}$/.test(input.code) || input.token.length < 16 || input.deviceHash.length < 16) return { ok: false };
  const tokenHash = await hashGateValue(input.token);
  const codeHash = await hashGateValue(input.code);
  const sessionHash = await hashGateValue(crypto.randomUUID());
  const redeemed = await rpc<RedeemRow>(
    "redeem_gate_link",
    { p_token_hash: tokenHash, p_code_hash: codeHash, p_device_hash: input.deviceHash, p_session_hash: sessionHash },
    `select public.redeem_gate_link($1, $2, $3, $4) as result`,
    [tokenHash, codeHash, input.deviceHash, sessionHash],
  );
  if (!redeemed?.ok || !redeemed.event_id) return { ok: false };
  const packed = await rpc<PackRow>(
    "gate_pack",
    { p_session_hash: sessionHash, p_device_hash: input.deviceHash },
    `select public.gate_pack($1, $2) as result`,
    [sessionHash, input.deviceHash],
  );
  if (!packed?.ok) return { ok: false };
  let title = "Gate";
  if (localSql()) {
    const rows = await asGate<Array<{ title: string }>>(`select title from public.events where id = $1::uuid`, [redeemed.event_id]);
    title = rows[0]?.title ?? title;
  }
  return {
    ok: true,
    sessionHash,
    pack: packFromRows({
      eventId: String(packed.eventId ?? redeemed.event_id),
      title,
      endsAt: packed.endsAt ?? redeemed.ends_at ?? null,
      tickets: packed.tickets ?? [],
    }),
  };
}

export async function syncStaffScans(input: { sessionHash: string; deviceHash: string; scans: IncomingScan[] }): Promise<{
  ok: boolean;
  accepted: number;
  rejected: number;
  scans: StoredScanRow[];
  error?: string;
}> {
  const packed = await rpc<PackRow>(
    "gate_pack",
    { p_session_hash: input.sessionHash, p_device_hash: input.deviceHash },
    `select public.gate_pack($1, $2) as result`,
    [input.sessionHash, input.deviceHash],
  );
  if (!packed?.ok || !packed.eventId) return { ok: false, accepted: 0, rejected: 0, scans: [], error: packed?.error ?? "unauthorized" };
  const tickets = (packed.tickets ?? []).map((row) => toTicket(row, packed.eventId ?? ""));
  const serverNowMs = Date.now();
  const proofKey = gateProofKey();
  const verified = [];
  for (const scan of input.scans.slice(0, 100)) {
    const ticket = tickets.find((item) => item.token === scan.token) ?? null;
    verified.push(
      await verifySyncScan({
        scan,
        ticket,
        eventId: packed.eventId,
        serverNowMs,
        proofKey,
        redeemedAtMs: clockMillis(packed.redeemedAt) ?? undefined,
        eventStartsAtMs: clockMillis(packed.startsAt),
        eventEndsAtMs: clockMillis(packed.endsAt),
      }),
    );
  }
  const body = {
    deviceHash: input.deviceHash,
    scans: verified.map((scan) => ({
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
  const result = await rpc<{ ok?: boolean; error?: string; scans?: StoredScanRow[] }>(
    "sync_gate_scans",
    { p_session_hash: input.sessionHash, p_body: body, p_proof_key: proofKey },
    `select public.sync_gate_scans($1, $2::jsonb, $3) as result`,
    [input.sessionHash, body, proofKey],
  );
  const scans = result?.scans ?? [];
  const accepted = scans.filter((scan) => scan.verdict === "valid").length;
  const rejected = scans.filter((scan) => scan.verdict !== "valid").length;
  if (!result?.ok) return { ok: false, accepted, rejected, scans, error: result?.error ?? "unauthorized" };
  return { ok: true, accepted, rejected, scans };
}

export async function localGateView(eventId: string): Promise<{ title: string; checkedIn: number } | null> {
  if (!localSql() && !createServiceClient()) return null;
  const rows = await asGate<Array<{ title: string; counts: { ok?: boolean; checked_in?: number } }>>(
    `select event.title,
            public.gate_counts(member.profile_id, event.id) as counts
       from public.events as event
       join public.organizer_members as member on member.organizer_id = event.organizer_id and member.role = 'owner'
      where event.id = $1::uuid
      limit 1`,
    [eventId],
  );
  const row = rows[0];
  if (!row?.counts?.ok) return null;
  return { title: row.title, checkedIn: Number(row.counts.checked_in ?? 0) };
}

export async function createStaffLinkDb(eventId: string, label: string): Promise<{ token: string; code: string } | null> {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  const tokenHash = await hashGateValue(token);
  const codeHash = await hashGateValue(code);
  const rows = await asGate<Array<{ result: { ok?: boolean } }>>(
    `select public.create_gate_link(
       (select member.profile_id
          from public.organizer_members as member
          join public.events as event on event.organizer_id = member.organizer_id
         where event.id = $1::uuid and member.role = 'owner'
         limit 1),
       $1::uuid,
       $2,
       $3,
       $4,
       pg_catalog.now() + interval '1 hour',
       null
     ) as result`,
    [eventId, label.slice(0, 80) || "Door", tokenHash, codeHash],
  );
  if (!rows[0]?.result?.ok) return null;
  return { token, code };
}

export async function revokeStaffLinkDb(eventId: string, linkId: string): Promise<boolean> {
  const rows = await asGate<Array<{ result: { ok?: boolean } }>>(
    `select public.revoke_gate_link(
       (select member.profile_id
          from public.organizer_members as member
          join public.events as event on event.organizer_id = member.organizer_id
         where event.id = $1::uuid and member.role = 'owner'
         limit 1),
       $2::uuid
     ) as result`,
    [eventId, linkId],
  );
  return Boolean(rows[0]?.result?.ok);
}

export async function unlockStaffLinkDb(eventId: string, linkId: string): Promise<boolean> {
  const rows = await asGate<Array<{ result: { ok?: boolean } }>>(
    `select public.unlock_gate_link(
       (select member.profile_id
          from public.organizer_members as member
          join public.events as event on event.organizer_id = member.organizer_id
         where event.id = $1::uuid and member.role = 'owner'
         limit 1),
       $2::uuid
     ) as result`,
    [eventId, linkId],
  );
  return Boolean(rows[0]?.result?.ok);
}
