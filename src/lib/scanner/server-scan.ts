import { createHmac } from "node:crypto";

import { base64UrlToBytes, bytesToBase64Url, decodeQrText } from "@/lib/tickets/codec";
import { openTicketCode } from "@/lib/tickets/keys";

import { backupMatches } from "./backup";

/**
 * A phone may be up to two minutes ahead of the server. Older times are kept
 * when they are after this phone opened the list and inside the event
 * (start through 24 hours after the end). Anything else is rejected.
 */
export const CLOCK_SKEW_MS = 2 * 60 * 1000;
const EVENT_GRACE_MS = 24 * 60 * 60 * 1000;

export type IncomingScan = {
  clientScanId?: string;
  token?: string;
  method?: string;
  verdict?: string;
  scannedAt?: string;
  qr?: string;
  backupCode?: string;
  deviceLabel?: string;
};

export type ServerTicket = {
  token: string;
  publicKey: string;
  revocation: number;
  fixedQr: boolean;
  voided: boolean;
  eventId: string;
  backupCodeHash: string;
};

export type VerifiedScan = {
  clientScanId: string;
  token: string;
  method: "qr" | "backup" | "name";
  verdict: "valid" | "invalid";
  signatureOk: boolean;
  countsAsQr: boolean;
  admitted: boolean;
  scannedAt: string;
  proof: string;
  reason: string;
};

export type ScanClock = {
  redeemedAtMs?: number;
  eventStartsAtMs?: number | null;
  eventEndsAtMs?: number | null;
};

export function boundedScanTime(
  clientIso: string | undefined,
  serverNowMs: number,
  clock: ScanClock = {},
): { ok: true; scannedAt: string; atMs: number } | { ok: false; reason: string } {
  const parsed = Date.parse(clientIso ?? "");
  if (!Number.isFinite(parsed)) return { ok: false, reason: "Unreadable scan time" };
  if (clock.redeemedAtMs != null && parsed < clock.redeemedAtMs) return { ok: false, reason: "Before this phone opened the list" };
  if (parsed > serverNowMs + CLOCK_SKEW_MS) return { ok: false, reason: "After the server clock" };
  if (clock.eventStartsAtMs != null && parsed < clock.eventStartsAtMs) return { ok: false, reason: "Outside the event" };
  if (clock.eventEndsAtMs != null && parsed > clock.eventEndsAtMs + EVENT_GRACE_MS) return { ok: false, reason: "Outside the event" };
  return { ok: true, scannedAt: new Date(parsed).toISOString(), atMs: parsed };
}

export function proofCanonical(scan: Pick<VerifiedScan, "clientScanId" | "token" | "method" | "signatureOk" | "scannedAt" | "countsAsQr">): string {
  return [
    scan.clientScanId,
    scan.token,
    scan.method,
    scan.signatureOk ? "true" : "false",
    scan.scannedAt,
    scan.countsAsQr ? "true" : "false",
  ].join("|");
}

export function scanProof(key: string, canonical: string): string {
  if (!key) return "";
  return createHmac("sha256", key).update(canonical).digest("hex");
}

function methodOf(value: string | undefined): "qr" | "backup" | "name" {
  if (value === "qr" || value === "backup" || value === "name") return value;
  return "name";
}

/** The phone's verdict is ignored. QR uses openTicketCode. Backup uses the stored hash. */
export async function verifySyncScan(input: {
  scan: IncomingScan;
  ticket: ServerTicket | null;
  eventId: string;
  serverNowMs: number;
  proofKey: string;
  redeemedAtMs?: number;
  eventStartsAtMs?: number | null;
  eventEndsAtMs?: number | null;
}): Promise<VerifiedScan> {
  const method = methodOf(input.scan.method);
  const token = String(input.scan.token ?? "");
  const bounded = boundedScanTime(input.scan.scannedAt, input.serverNowMs, {
    redeemedAtMs: input.redeemedAtMs,
    eventStartsAtMs: input.eventStartsAtMs,
    eventEndsAtMs: input.eventEndsAtMs,
  });
  const ticket = input.ticket;
  const sameEvent = ticket !== null && ticket.eventId === input.eventId && ticket.token === token && !ticket.voided;
  if (!bounded.ok) {
    return {
      clientScanId: String(input.scan.clientScanId ?? ""),
      token,
      method,
      verdict: "invalid",
      signatureOk: false,
      countsAsQr: false,
      admitted: false,
      scannedAt: "",
      proof: "",
      reason: bounded.reason,
    };
  }
  const scannedAt = bounded.scannedAt;
  let signatureOk = false;
  let admitted = false;
  let reason = "Not checked";

  if (method === "qr") {
    const decoded = input.scan.qr ? decodeQrText(input.scan.qr) : null;
    const qrToken = decoded ? bytesToBase64Url(decoded.token) : "";
    if (sameEvent && decoded && qrToken === token && ticket) {
      const opened = await openTicketCode(input.scan.qr ?? "", {
        publicKey: base64UrlToBytes(ticket.publicKey),
        revocation: ticket.revocation,
        fixed: ticket.fixedQr,
        nowMs: bounded.atMs,
        offsetMs: 0,
      });
      signatureOk = opened.ok;
    }
    admitted = signatureOk;
    reason = signatureOk ? "Valid ticket" : ticket?.voided ? "Voided ticket" : sameEvent ? "Edited ticket" : "Wrong event";
  } else if (method === "backup") {
    if (sameEvent && ticket && input.scan.backupCode) {
      admitted = await backupMatches(ticket.backupCodeHash, token, input.scan.backupCode);
    }
    reason = admitted ? "Valid ticket" : ticket?.voided ? "Voided ticket" : "Code not recognised";
  } else if (sameEvent) {
    admitted = true;
    reason = "Checked in by name";
  } else {
    reason = ticket?.voided ? "Voided ticket" : "Wrong event";
  }

  const countsAsQr = admitted && method === "qr" && signatureOk;
  const decision: VerifiedScan = {
    clientScanId: String(input.scan.clientScanId ?? ""),
    token,
    method,
    verdict: admitted ? "valid" : "invalid",
    signatureOk,
    countsAsQr,
    admitted,
    scannedAt,
    proof: "",
    reason,
  };
  if (admitted) decision.proof = scanProof(input.proofKey, proofCanonical(decision));
  return decision;
}
