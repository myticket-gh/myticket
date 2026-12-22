import { BACKUP_ALPHABET, base64UrlToBytes, bytesToBase64Url } from "@/lib/tickets/codec";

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

/** PBKDF2-SHA256. Hosted Workers reject more than 100,000 iterations. */
export const BACKUP_KDF_ITERATIONS = 100_000;

function raw(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function deriveBackup(token: string, code: string, salt: Uint8Array): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey(
    "raw",
    raw(new TextEncoder().encode(`${token}\n${code.trim().toUpperCase()}`)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: raw(salt), iterations: BACKUP_KDF_ITERATIONS },
    material,
    256,
  );
  return new Uint8Array(bits);
}

export async function backupCodeHash(token: string, code: string, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<string> {
  const digest = await deriveBackup(token, code, salt);
  const prefix = code.trim().toUpperCase().slice(0, 2);
  return `pbkdf2-sha256$${BACKUP_KDF_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(digest)}$${prefix}`;
}

export async function backupMatches(stored: string, token: string, code: string): Promise<boolean> {
  if (!stored || !code.trim()) return false;
  const parts = stored.split("$");
  if (parts.length < 5) return false;
  const [name, rounds, saltText, digest, storedPrefix] = parts;
  if (name !== "pbkdf2-sha256" || Number(rounds) !== BACKUP_KDF_ITERATIONS || !saltText || !digest || !storedPrefix) return false;
  const actual = bytesToBase64Url(await deriveBackup(token, code, base64UrlToBytes(saltText)));
  return sameHash(actual, digest);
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

function usableBackupCode(code: string): string | null {
  const normalized = code.trim().toUpperCase();
  if (normalized.length !== 8) return null;
  if ([...normalized].some((char) => !BACKUP_ALPHABET.includes(char))) return null;
  return normalized;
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
  const code = usableBackupCode(input.code);
  if (!code) {
    return {
      kind: "invalid",
      title: "INVALID",
      reason: "Code not recognised",
      method: "backup",
      countsAsQr: false,
      admitted: false,
    };
  }
  const prefix = code.slice(0, 2);
  let match: BackupTicket | null = null;
  for (const ticket of input.tickets) {
    if (ticket.voided) continue;
    const storedPrefix = ticket.backupCodeHash.split("$")[4];
    if (!storedPrefix || storedPrefix !== prefix) continue;
    if (await backupMatches(ticket.backupCodeHash, ticket.token, code)) {
      match = ticket;
      break;
    }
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
      token: match.token,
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
    token: match.token,
    holderName: match.holderName,
    phoneLast4: match.phoneLast4,
    method: "backup",
    countsAsQr: false,
    admitted: true,
  };
}
