import { base64UrlToBytes, bytesToBase64Url } from "@/lib/tickets/codec";

export type SealedPack = { iv: string; ciphertext: string };

function raw(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** A key that stays on this phone. exportKey must fail. */
export function createVaultKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function sealVault(key: CryptoKey, value: unknown): Promise<SealedPack> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv: raw(iv) }, key, raw(plain));
  return { iv: bytesToBase64Url(iv), ciphertext: bytesToBase64Url(new Uint8Array(cipher)) };
}

export async function openVault(key: CryptoKey, sealed: SealedPack): Promise<unknown> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: raw(base64UrlToBytes(sealed.iv)) },
    key,
    raw(base64UrlToBytes(sealed.ciphertext)),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
