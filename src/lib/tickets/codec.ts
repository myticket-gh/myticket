/** Backup codes skip 0, O, 1 and I so a gate keypad and a dim screen are not confused. */
export const BACKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const ROTATION_MS = 30_000;

/** Sentinel window for a Fixed QR. It does not move with the clock. */
export const FIXED_WINDOW = 0xffffffff;

export function timeWindow(nowMs: number, offsetMs: number): number {
  return Math.floor((nowMs + offsetMs) / ROTATION_MS);
}

/** Whole seconds until the next 30-second window. Always 1 to 30. */
export function secondsLeft(nowMs: number, offsetMs: number): number {
  const into = (nowMs + offsetMs) % ROTATION_MS;
  const remaining = into === 0 ? ROTATION_MS : ROTATION_MS - into;
  return Math.ceil(remaining / 1000);
}

export function backupCode(random: () => Uint8Array = () => crypto.getRandomValues(new Uint8Array(8))): string {
  const bytes = random();
  if (bytes.length < 8) throw new Error("backup_random");
  let code = "";
  for (let index = 0; index < 8; index += 1) {
    code += BACKUP_ALPHABET[bytes[index] % BACKUP_ALPHABET.length];
  }
  return code;
}

export function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function signingMessage(token: Uint8Array, window: number, revocation: number): Uint8Array {
  return new TextEncoder().encode(`M1|${bytesToHex(token)}|${window}|${revocation}`);
}

/** 88 bytes: magic, token, window, revocation, signature. The QR is this, base64url-encoded. */
export function encodeQrText(token: Uint8Array, window: number, revocation: number, signature: Uint8Array): string {
  if (token.length !== 16 || signature.length !== 64) throw new Error("ticket_payload");
  const bytes = new Uint8Array(88);
  bytes[0] = 0x4d;
  bytes[1] = 0x31;
  bytes.set(token, 2);
  const view = new DataView(bytes.buffer);
  view.setUint32(18, window >>> 0);
  view.setUint16(22, revocation & 0xffff);
  bytes.set(signature, 24);
  return bytesToBase64Url(bytes);
}

export function decodeQrText(text: string): { token: Uint8Array; window: number; revocation: number; signature: Uint8Array } | null {
  try {
    const bytes = base64UrlToBytes(text);
    if (bytes.length !== 88 || bytes[0] !== 0x4d || bytes[1] !== 0x31) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      token: bytes.slice(2, 18),
      window: view.getUint32(18),
      revocation: view.getUint16(22),
      signature: bytes.slice(24),
    };
  } catch {
    return null;
  }
}
