import { base64UrlToBytes, bytesToBase64Url, decodeQrText, timeWindow } from "@/lib/tickets/codec";
import { openTicketCode } from "@/lib/tickets/keys";

export type PackTicket = {
  token: string;
  publicKey: string;
  revocation: number;
  fixedQr: boolean;
  holderName: string;
  tierName: string;
  voided: boolean;
  phoneLast4: string;
  backupCodeHash: string;
  eventId: string;
};

export type LocalScan = {
  token: string;
  admitted: boolean;
  scannedAt: string;
  verdict: string;
};

export type ScanVerdict = {
  kind: "valid" | "invalid" | "already" | "wrong";
  title: string;
  reason: string;
  token?: string;
  holderName?: string;
  phoneLast4?: string;
  firstScannedAt?: string;
  method: "qr" | "backup" | "name";
  countsAsQr: boolean;
  admitted: boolean;
};

function verdict(partial: Omit<ScanVerdict, "method" | "countsAsQr" | "admitted"> & Partial<ScanVerdict>): ScanVerdict {
  return {
    method: "qr",
    countsAsQr: false,
    admitted: false,
    ...partial,
  };
}

/** Offline check. Calls the Slice 2 verifier, then void and already-scanned. */
export async function judgeQr(input: {
  text: string;
  eventId: string;
  tickets: PackTicket[];
  nowMs: number;
  offsetMs: number;
  scans: LocalScan[];
}): Promise<ScanVerdict> {
  const decoded = decodeQrText(input.text);
  if (!decoded) return verdict({ kind: "invalid", title: "INVALID", reason: "Edited ticket" });
  const token = bytesToBase64Url(decoded.token);
  const row = input.tickets.find((item) => item.token === token && item.eventId === input.eventId);
  if (!row) return verdict({ kind: "wrong", title: "WRONG EVENT", reason: "Wrong event" });

  const opened = await openTicketCode(input.text, {
    publicKey: base64UrlToBytes(row.publicKey),
    revocation: row.revocation,
    fixed: row.fixedQr,
    nowMs: input.nowMs,
    offsetMs: input.offsetMs,
  });
  if (!opened.ok) {
    const stale = !row.fixedQr && Math.abs(timeWindow(input.nowMs, input.offsetMs) - decoded.window) > 1;
    return verdict({ kind: "invalid", title: "INVALID", reason: stale ? "Code too old" : "Edited ticket", token: row.token });
  }
  if (row.voided) return verdict({ kind: "invalid", title: "INVALID", reason: "Voided ticket", token: row.token });

  const prior = input.scans.find((scan) => scan.token === token && scan.admitted);
  if (prior) {
    return verdict({
      kind: "already",
      title: "ALREADY SCANNED",
      reason: "Already scanned",
      token: row.token,
      holderName: row.holderName,
      firstScannedAt: prior.scannedAt,
    });
  }

  return verdict({
    kind: "valid",
    title: "VALID",
    reason: "Valid ticket",
    token: row.token,
    holderName: row.holderName,
    phoneLast4: row.phoneLast4,
    method: "qr",
    countsAsQr: true,
    admitted: true,
  });
}
