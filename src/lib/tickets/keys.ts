import { sha512 } from "@noble/hashes/sha2.js";
import * as ed from "@noble/ed25519";

import { appEnvironment } from "@/lib/runtime-env";

import { base64UrlToBytes, bytesToBase64Url, decodeQrText, encodeQrText, FIXED_WINDOW, signingMessage, timeWindow } from "./codec";

ed.etc.sha512Sync = (...messages: Uint8Array[]) => sha512(ed.etc.concatBytes(...messages));

const LOCAL_KID = "local";

export type SealInput = {
  token: Uint8Array;
  revocation: number;
  fixed: boolean;
  nowMs: number;
  offsetMs: number;
};

export type SealedCode = {
  text: string;
  window: number;
  publicKey: Uint8Array;
  privateKey: Uint8Array;
  keyId: string;
  privateCiphertext: string;
};

export type OpenInput = {
  publicKey: Uint8Array;
  revocation: number;
  fixed: boolean;
  nowMs: number;
  offsetMs: number;
};

/** Current wrapping key, plus older ids so a rotated key can still open yesterday's tickets. */
export function wrappingKeys(): { current: string; keys: Map<string, Uint8Array> } {
  const keys = new Map<string, Uint8Array>();
  const raw = process.env.TICKET_KEY_ENCRYPTION_KEYS?.trim() ?? "";
  for (const part of raw.split(",")) {
    if (!part) continue;
    const splitAt = part.indexOf(":");
    if (splitAt < 1) continue;
    const id = part.slice(0, splitAt).trim();
    const bytes = base64UrlToBytes(part.slice(splitAt + 1).trim());
    if (id && bytes.length === 32) keys.set(id, bytes);
  }
  const environment = appEnvironment();
  const locked = environment === "production" || environment === "staging";
  if (locked) {
    for (const bytes of keys.values()) {
      if (isPublishedStandIn(bytes)) throw new Error("ticket_key_missing");
    }
  }
  const kid = process.env.TICKET_KEY_ENCRYPTION_KID?.trim() ?? "";
  if (kid && keys.has(kid)) return { current: kid, keys };
  if (locked) throw new Error("ticket_key_missing");
  keys.set(LOCAL_KID, new Uint8Array(32).fill(7));
  return { current: LOCAL_KID, keys };
}

/** The local stand-in published in source. Staging and production must not accept it under any name. */
function isPublishedStandIn(bytes: Uint8Array): boolean {
  if (bytes.length !== 32) return false;
  for (const byte of bytes) if (byte !== 7) return false;
  return true;
}

function rawBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

export async function encryptBytes(plain: Uint8Array, kid = wrappingKeys().current): Promise<{ kid: string; ciphertext: string }> {
  const keyBytes = wrappingKeys().keys.get(kid);
  if (!keyBytes) throw new Error("ticket_key_missing");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cryptoKey = await crypto.subtle.importKey("raw", rawBytes(keyBytes), "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, rawBytes(plain)));
  const packed = new Uint8Array(iv.length + cipher.length);
  packed.set(iv);
  packed.set(cipher, iv.length);
  return { kid, ciphertext: bytesToBase64Url(packed) };
}

export async function decryptBytes(kid: string, ciphertext: string): Promise<Uint8Array> {
  const keyBytes = wrappingKeys().keys.get(kid);
  if (!keyBytes) throw new Error("ticket_key_missing");
  const packed = base64UrlToBytes(ciphertext);
  if (packed.length < 13) throw new Error("ticket_ciphertext");
  const cryptoKey = await crypto.subtle.importKey("raw", rawBytes(keyBytes), "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: rawBytes(packed.slice(0, 12)) }, cryptoKey, rawBytes(packed.slice(12)));
  return new Uint8Array(plain);
}

export function newTicketKey(): { privateKey: Uint8Array; publicKey: Uint8Array } {
  const privateKey = ed.utils.randomPrivateKey();
  return { privateKey, publicKey: ed.getPublicKey(privateKey) };
}

export async function sealTicketCode(input: SealInput): Promise<SealedCode> {
  const { privateKey, publicKey } = newTicketKey();
  const wrapped = await encryptBytes(privateKey);
  const window = input.fixed ? FIXED_WINDOW : timeWindow(input.nowMs, input.offsetMs);
  const signature = ed.sign(signingMessage(input.token, window, input.revocation), privateKey);
  return {
    text: encodeQrText(input.token, window, input.revocation, signature),
    window,
    publicKey,
    privateKey,
    keyId: wrapped.kid,
    privateCiphertext: wrapped.ciphertext,
  };
}

export async function openTicketCode(text: string, input: OpenInput): Promise<{ ok: true; window: number } | { ok: false }> {
  const decoded = decodeQrText(text);
  if (!decoded) return { ok: false };
  if (decoded.revocation !== input.revocation) return { ok: false };
  if (input.fixed) {
    if (decoded.window !== FIXED_WINDOW) return { ok: false };
  } else if (Math.abs(timeWindow(input.nowMs, input.offsetMs) - decoded.window) > 1) {
    return { ok: false };
  }
  const message = signingMessage(decoded.token, decoded.window, decoded.revocation);
  const valid = ed.verify(decoded.signature, message, input.publicKey);
  return valid ? { ok: true, window: decoded.window } : { ok: false };
}

export function signWindow(privateKey: Uint8Array, token: Uint8Array, window: number, revocation: number): string {
  const signature = ed.sign(signingMessage(token, window, revocation), privateKey);
  return encodeQrText(token, window, revocation, signature);
}
