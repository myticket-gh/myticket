import { isLocalPreview } from "@/lib/checkout/memory";

import { ticketRpc } from "./db";
import { issueTickets, memoryReferenceForToken, type IssuedTicket, type OrderSnap } from "./issue";
import { decryptBytes } from "./keys";
import { sealRotatedTicket } from "./seal";
import { bytesToBase64Url } from "./codec";
import { googleSaveUrl } from "./wallet";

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
