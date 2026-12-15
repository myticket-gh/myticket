import { backupCodeHash } from "@/lib/scanner/backup";

import { backupCode, bytesToBase64Url } from "./codec";
import { ticketRpc } from "./db";
import { encryptBytes, newTicketKey } from "./keys";

export type SealedTicket = {
  publicKey: string;
  privateKey: string;
  keyId: string;
  backupCode: string;
};

/** Install a real key only after SQL has tombstoned the previous one and no offer is pending. */
export async function sealRotatedTicket(token: string): Promise<SealedTicket | null> {
  if (token.length < 16) return null;
  const { privateKey, publicKey } = newTicketKey();
  const wrappedKey = await encryptBytes(privateKey);
  const code = backupCode();
  const wrappedCode = await encryptBytes(new TextEncoder().encode(code), wrappedKey.kid);
  const backupHash = await backupCodeHash(token, code);
  const data = await ticketRpc<Record<string, unknown>>("seal_rotated_ticket", {
    p_token: token,
    p_public_key: bytesToBase64Url(publicKey),
    p_private_ciphertext: wrappedKey.ciphertext,
    p_key_id: wrappedKey.kid,
    p_backup_ciphertext: wrappedCode.ciphertext,
    p_backup_hash: backupHash,
  });
  if (!data || data.ok !== true) return null;
  return {
    publicKey: bytesToBase64Url(publicKey),
    privateKey: bytesToBase64Url(privateKey),
    keyId: wrappedKey.kid,
    backupCode: code,
  };
}
