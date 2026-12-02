import { bytesToBase64Url } from "@/lib/tickets/codec";

import type { LocalScan, ScanVerdict } from "./verify";

export type BackupLock = { wrong: number; lockedUntil: number | null };

export type BackupTicket = {
  token: string;
  holderName: string;
  phoneLast4: string;
  backupCodeHash: string;
  voided: boolean;
};

const LOCK_MS = 5 * 60 * 1000;

export async function backupCodeHash(token: string, code: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${token}\n${code.trim().toUpperCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function backupMatches(stored: string, token: string, code: string): Promise<boolean> {
  if (!stored || !code.trim()) return false;
  return sameHash(await backupCodeHash(token, code), stored);
}

function sameHash(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  const length = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let index = 0; index < length; index += 1) diff |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return diff === 0;
}

export function noteWrongBackup(lock: BackupLock, nowMs: number): { lock: BackupLock } {
  if (lock.lockedUntil !== null && nowMs < lock.lockedUntil) return { lock };
  const expired = lock.lockedUntil !== null && nowMs >= lock.lockedUntil;
  const wrong = (expired ? 0 : lock.wrong) + 1;
  if (wrong >= 5) return { lock: { wrong, lockedUntil: nowMs + LOCK_MS } };
  return { lock: { wrong, lockedUntil: null } };
}

export async function judgeBackup(input: {
  code: string;
  tickets: BackupTicket[];
  lock: BackupLock;
  nowMs: number;
  scans: LocalScan[];
}): Promise<ScanVerdict> {
  if (input.lock.lockedUntil !== null && input.nowMs < input.lock.lockedUntil) {
    return {
      kind: "invalid",
      title: "INVALID",
      reason: "Code entry locked",
      method: "backup",
      countsAsQr: false,
      admitted: false,
    };
  }
  let match: BackupTicket | null = null;
  for (const ticket of input.tickets) {
    const candidate = await backupCodeHash(ticket.token, input.code);
    if (sameHash(candidate, ticket.backupCodeHash) && !ticket.voided) match = ticket;
  }
  if (!match) {
    return {
      kind: "invalid",
      title: "INVALID",
      reason: "Code not recognised",
      method: "backup",
      countsAsQr: false,
      admitted: false,
    };
  }
  const prior = input.scans.find((scan) => scan.token === match?.token && scan.admitted);
  if (prior) {
    return {
      kind: "already",
      title: "ALREADY SCANNED",
      reason: "Already scanned",
      holderName: match.holderName,
      phoneLast4: match.phoneLast4,
      firstScannedAt: prior.scannedAt,
      method: "backup",
      countsAsQr: false,
      admitted: false,
    };
  }
  return {
    kind: "valid",
    title: "VALID",
    reason: "Valid ticket",
    holderName: match.holderName,
    phoneLast4: match.phoneLast4,
    method: "backup",
    countsAsQr: false,
    admitted: true,
  };
}
