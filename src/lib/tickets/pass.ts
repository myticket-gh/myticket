import { isLocalPreview } from "@/lib/checkout/memory";

import { ticketRpc } from "./db";
import { issueTickets, memoryReferenceForToken, type IssuedTicket, type OrderSnap } from "./issue";
import { decryptBytes } from "./keys";
import { bytesToBase64Url } from "./codec";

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
  }>;
};

export async function passForReference(reference: string): Promise<PassPayload | null> {
  if (reference.length < 8 || reference.length > 80) return null;
  const issued = await issueTickets(reference);
  return shape(issued.order, issued.tickets);
}

export async function passForToken(token: string): Promise<PassPayload | null> {
  if (token.length < 16 || token.length > 80) return null;
  if (isLocalPreview()) {
    const reference = memoryReferenceForToken(token);
    if (!reference) return null;
    const issued = await issueTickets(reference);
    const ticket = issued.tickets.find((item) => item.token === token);
    if (!ticket) return null;
    return shape(issued.order, [ticket]);
  }
  const data = await ticketRpc<Record<string, unknown> | null>("pass_for_token", { p_token: token });
  if (!data || data.ok !== true) return null;
  const order = orderFromToken(data);
  const ticket = await revealToken(order, data);
  return shape(order, [ticket]);
}

function shape(order: OrderSnap, tickets: IssuedTicket[]): PassPayload {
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
    tickets: tickets.map((ticket) => ({
      token: ticket.token,
      seq: ticket.seq,
      holderName: ticket.holderName,
      publicKey: ticket.publicKey,
      privateKey: ticket.privateKey,
      revocation: ticket.revocation,
      backupCode: ticket.backupCode,
      fixedQr: ticket.fixedQr,
    })),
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
