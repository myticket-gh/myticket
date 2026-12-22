import { isLocalPreview } from "@/lib/checkout/memory";
import { appEnvironment } from "@/lib/runtime-env";

import { base64UrlToBytes, bytesToBase64Url } from "./codec";
import { ticketRpc } from "./db";
import { issueTickets, memoryReferenceForToken, type IssuedTicket, type OrderSnap } from "./issue";
import { decryptBytes, wrappingKeys } from "./keys";
import { sealRotatedTicket } from "./seal";
import { googleSaveUrl } from "./wallet";

export const PASS_SESSION_COOKIE = "mt_pass_session";
export const PASS_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type PassSessionKind = "reference" | "token";

export type PassSession = {
  kind: PassSessionKind;
  id: string;
  exp: number;
};

export type PassPayload = {
  serverNow: number;
  reference: string;
  title: string;
  venue: string;
  startsAt: string | null;
  endsAt: string | null;
  fixedQr: boolean;
  slug: string;
  tierName: string;
  tickets: Array<{
    token: string;
    seq: number;
    holderName: string;
    publicKey: string;
    privateKey: string;
    revocation: number;
    backupCode: string;
    fixedQr: boolean;
    googleWalletUrl: string | null;
  }>;
};

export async function passForReference(reference: string): Promise<PassPayload | null> {
  if (reference.length < 8 || reference.length > 80) return null;
  const issued = await issueTickets(reference);
  return await shape(issued.order, issued.tickets);
}

export async function passForToken(token: string): Promise<PassPayload | null> {
  if (token.length < 16 || token.length > 80) return null;
  if (isLocalPreview()) {
    const reference = memoryReferenceForToken(token);
    if (!reference) return null;
    const issued = await issueTickets(reference);
    const ticket = issued.tickets.find((item) => item.token === token);
    if (!ticket) return null;
    return await shape(issued.order, [ticket]);
  }
  const data = await ticketRpc<Record<string, unknown> | null>("pass_for_token", { p_token: token });
  if (!data || data.ok !== true) return null;
  const order = orderFromToken(data);
  const ticket = await revealToken(order, data);
  return await shape(order, [ticket]);
}

async function shape(order: OrderSnap, tickets: IssuedTicket[]): Promise<PassPayload> {
  return {
    serverNow: Date.now(),
    reference: order.reference,
    title: order.title,
    venue: order.venue,
    startsAt: order.startsAt,
    endsAt: order.endsAt,
    fixedQr: order.fixedQr,
    slug: order.slug,
    tierName: order.tierName,
    tickets: await Promise.all(
      tickets.map(async (ticket) => ({
        token: ticket.token,
        seq: ticket.seq,
        holderName: ticket.holderName,
        publicKey: ticket.publicKey,
        privateKey: ticket.privateKey,
        revocation: ticket.revocation,
        backupCode: ticket.backupCode,
        fixedQr: ticket.fixedQr,
        googleWalletUrl: ticket.privateKey
          ? await googleSaveUrl({
          token: ticket.token,
          holderName: ticket.holderName,
          privateKey: Buffer.from(ticket.privateKey, "base64url"),
          revocation: ticket.revocation,
          title: order.title,
          venue: order.venue,
          startsAt: order.startsAt,
          endsAt: order.endsAt,
          eventId: order.eventId,
        })
          : null,
      })),
    ),
  };
}

function orderFromToken(data: Record<string, unknown>): OrderSnap {
  return {
    orderId: "",
    reference: String(data.reference ?? ""),
    status: "paid",
    buyerName: String(data.holder_name ?? ""),
    email: null,
    phone: null,
    quantity: 1,
    admitsCount: 1,
    eventId: "",
    tierId: "",
    title: String(data.title ?? "Event"),
    venue: String(data.venue ?? ""),
    startsAt: typeof data.starts_at === "string" ? data.starts_at : null,
    endsAt: typeof data.ends_at === "string" ? data.ends_at : null,
    fixedQr: data.fixed_qr === true,
    tierName: String(data.tier_name ?? "Ticket"),
    slug: String(data.slug ?? ""),
  };
}

function rawKeyBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

async function passSessionKey(): Promise<CryptoKey> {
  const wrap = wrappingKeys();
  const bytes = wrap.keys.get(wrap.current);
  if (!bytes) throw new Error("ticket_key_missing");
  return crypto.subtle.importKey("raw", rawKeyBytes(bytes), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function encodeSessionPayload(session: PassSession): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(session)));
}

/** Mint a signed pass-session value. `nowMs` is the issue time used to compute expiry. */
export async function issuePassSession(input: {
  kind: PassSessionKind;
  id: string;
  nowMs?: number;
}): Promise<string> {
  const nowMs = input.nowMs ?? Date.now();
  const session: PassSession = { kind: input.kind, id: input.id, exp: nowMs + PASS_SESSION_TTL_MS };
  const payload = encodeSessionPayload(session);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", await passSessionKey(), new TextEncoder().encode(payload)));
  return `${payload}.${bytesToBase64Url(mac)}`;
}

export async function readPassSession(value: string, nowMs = Date.now()): Promise<PassSession | null> {
  const split = value.lastIndexOf(".");
  if (split < 1) return null;
  const payload = value.slice(0, split);
  const macText = value.slice(split + 1);
  if (!payload || !macText) return null;
  let mac: Uint8Array;
  try {
    mac = base64UrlToBytes(macText);
  } catch {
    return null;
  }
  const ok = await crypto.subtle.verify("HMAC", await passSessionKey(), rawKeyBytes(mac), new TextEncoder().encode(payload));
  if (!ok) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as Partial<PassSession>;
    if (parsed.kind !== "reference" && parsed.kind !== "token") return null;
    if (typeof parsed.id !== "string" || parsed.id.length < 8 || parsed.id.length > 80) return null;
    if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp) || parsed.exp <= nowMs) return null;
    return { kind: parsed.kind, id: parsed.id, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function passSessionCookieHeader(value: string, request: Request): string {
  const secure = passCookieSecure(request);
  const parts = [
    `${PASS_SESSION_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(PASS_SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function readPassSessionCookie(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${PASS_SESSION_COOKIE}=`)) continue;
    return trimmed.slice(PASS_SESSION_COOKIE.length + 1);
  }
  return null;
}

function passCookieSecure(request: Request): boolean {
  const environment = appEnvironment();
  if (environment === "production" || environment === "staging") return true;
  try {
    if (new URL(request.url).protocol === "https:") return true;
  } catch {
    /* Fall through to forwarded proto. */
  }
  return request.headers.get("x-forwarded-proto") === "https";
}

async function revealToken(order: OrderSnap, data: Record<string, unknown>): Promise<IssuedTicket> {
  const keyId = String(data.key_id ?? "");
  const token = String(data.public_token ?? "");
  if (keyId === "transfer-held" || !data.private_ciphertext) {
    return {
      orderId: order.orderId,
      reference: order.reference,
      seq: Number(data.seq ?? 0),
      token,
      holderName: String(data.holder_name ?? ""),
      publicKey: String(data.public_key ?? ""),
      privateKey: "",
      keyId,
      backupCode: "",
      revocation: Number(data.revocation ?? 0),
      fixedQr: data.fixed_qr === true,
    };
  }
  if (keyId === "rotated-pending") {
    const sealed = await sealRotatedTicket(token);
    if (sealed) {
      return {
        orderId: order.orderId,
        reference: order.reference,
        seq: Number(data.seq ?? 0),
        token,
        holderName: String(data.holder_name ?? ""),
        publicKey: sealed.publicKey,
        privateKey: sealed.privateKey,
        keyId: sealed.keyId,
        backupCode: sealed.backupCode,
        revocation: Number(data.revocation ?? 0),
        fixedQr: data.fixed_qr === true,
      };
    }
  }
  const privateKey = await decryptBytes(keyId, String(data.private_ciphertext ?? ""));
  const backup = new TextDecoder().decode(await decryptBytes(keyId, String(data.backup_ciphertext ?? "")));
  return {
    orderId: order.orderId,
    reference: order.reference,
    seq: Number(data.seq ?? 0),
    token: String(data.public_token ?? ""),
    holderName: String(data.holder_name ?? ""),
    publicKey: String(data.public_key ?? ""),
    privateKey: bytesToBase64Url(privateKey),
    keyId,
    backupCode: backup,
    revocation: Number(data.revocation ?? 0),
    fixedQr: data.fixed_qr === true,
  };
}
