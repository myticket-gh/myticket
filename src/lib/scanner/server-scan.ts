import { createHmac } from "node:crypto";

import { base64UrlToBytes, bytesToBase64Url, decodeQrText } from "@/lib/tickets/codec";
import { openTicketCode } from "@/lib/tickets/keys";

import { backupMatches } from "./backup";

/**
 * A phone clock is kept only inside this window of the server receive time.
 * Outside it, the server clamps the stored time to its own clock so a
 * back-dated scan cannot win the earliest-admission race.
 * Two minutes covers a slow request without trusting an offline clock.
 */
export const CLOCK_SKEW_MS = 2 * 60 * 1000;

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

export function acceptedScanTime(clientIso: string | undefined, serverNowMs: number): string {
  const parsed = Date.parse(clientIso ?? "");
  if (!Number.isFinite(parsed) || Math.abs(parsed - serverNowMs) > CLOCK_SKEW_MS) {
    return new Date(serverNowMs).toISOString();
  }
  return new Date(parsed).toISOString();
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
}): Promise<VerifiedScan> {
  const method = methodOf(input.scan.method);
  const token = String(input.scan.token ?? "");
  const scannedAt = acceptedScanTime(input.scan.scannedAt, input.serverNowMs);
  const ticket = input.ticket;
  const sameEvent = ticket !== null && ticket.eventId === input.eventId && ticket.token === token && !ticket.voided;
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
        nowMs: input.serverNowMs,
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
