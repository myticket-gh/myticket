import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";

import { backupCodeHash } from "@/lib/scanner/backup";

import { backupCode, base64UrlToBytes, bytesToBase64Url } from "./codec";
import { ticketRpc } from "./db";
import type { IssuedTicket, OrderSnap, StoredTicket } from "./issue-types";
import { decryptBytes, encryptBytes, newTicketKey } from "./keys";
import { sealRotatedTicket } from "./seal";
import { enqueueTicketEmail, resetTicketMail } from "./mail";

export type { IssuedTicket, OrderSnap } from "./issue-types";

type MemoryBag = { rows: Array<StoredTicket & { orderId: string; reference: string }> };

function memoryBag(): MemoryBag {
  const g = globalThis as typeof globalThis & { __myticketIssued?: MemoryBag };
  if (!g.__myticketIssued) g.__myticketIssued = { rows: [] };
  return g.__myticketIssued;
}

export function resetIssuedTickets() {
  memoryBag().rows = [];
  resetTicketMail();
}

export function memoryReferenceForToken(token: string): string | null {
  return memoryBag().rows.find((row) => row.token === token)?.reference ?? null;
}

export async function issueTickets(reference: string): Promise<{ replay: boolean; tickets: IssuedTicket[]; order: OrderSnap }> {
  const order = await loadOrder(reference);
  if (!order) throw new Error("ticket_order_missing");
  if (order.status !== "paid") throw new Error("ticket_not_paid");
  const people = order.quantity * order.admitsCount;
  if (!Number.isInteger(people) || people < 1 || people > 10) throw new Error("ticket_count");

  const existing = await listStored(order.orderId);
  const replay = existing.length >= people;
  const stored = replay ? existing : await fillTickets(order, existing, people);
  if (stored.length < people) throw new Error("ticket_issue_incomplete");
  const tickets = await Promise.all(stored.slice(0, people).map((row) => reveal(order, row)));
  await enqueueTicketEmail(order, tickets);
  await noteTicketsIssued(order, stored.length);
  return { replay, tickets, order };
}

async function noteTicketsIssued(order: OrderSnap, count: number): Promise<void> {
  if (count !== order.quantity * order.admitsCount) return;
  if (isLocalPreview()) {
    const row = memoryStore().orders.find((item) => item.id === order.orderId);
    if (!row || row.status !== "paid") return;
    if (row.outcome === "paid" || row.outcome === "issued") row.outcome = "issued";
    return;
  }
  const noted = await ticketRpc<{ ok?: boolean }>("note_tickets_issued", { p_reference: order.reference });
  if (noted?.ok !== true) throw new Error("ticket_issue_incomplete");
}

async function fillTickets(order: OrderSnap, existing: StoredTicket[], people: number): Promise<StoredTicket[]> {
  const have = new Set(existing.map((row) => row.seq));
  const rows = [...existing];
  for (let seq = 0; seq < people; seq += 1) {
    if (have.has(seq)) continue;
    const made = await makeRow(order, seq);
    const saved = await insertRow(order, made);
    rows.push(saved);
    have.add(saved.seq);
  }
  return rows.sort((a, b) => a.seq - b.seq);
}

async function makeRow(order: OrderSnap, seq: number): Promise<StoredTicket> {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const { privateKey, publicKey } = newTicketKey();
  const wrappedKey = await encryptBytes(privateKey);
  const code = backupCode();
  const wrappedCode = await encryptBytes(new TextEncoder().encode(code), wrappedKey.kid);
  const backupHash = await backupCodeHash(token, code);
  return {
    seq,
    token,
    holderName: holderName(order.buyerName, seq),
    publicKey: bytesToBase64Url(publicKey),
    privateCiphertext: wrappedKey.ciphertext,
    backupCiphertext: wrappedCode.ciphertext,
    keyId: wrappedKey.kid,
    revocation: 0,
    fixedQr: order.fixedQr,
    backupCodeHash: backupHash,
  };
}

function heldTicket(order: OrderSnap, row: StoredTicket): IssuedTicket {
  return {
    orderId: order.orderId,
    reference: order.reference,
    seq: row.seq,
    token: row.token,
    holderName: row.holderName,
    publicKey: row.publicKey,
    privateKey: "",
    keyId: row.keyId,
    backupCode: "",
    revocation: row.revocation,
    fixedQr: row.fixedQr,
  };
}

function holderName(buyer: string, seq: number): string {
  const name = buyer.trim().slice(0, 60) || "Guest";
  return seq === 0 ? name : `Guest of ${name}`;
}

async function reveal(order: OrderSnap, row: StoredTicket): Promise<IssuedTicket> {
  if (row.keyId === "transfer-held" || !row.privateCiphertext) {
    return heldTicket(order, row);
  }
  if (row.keyId === "rotated-pending") {
    const sealed = await sealRotatedTicket(row.token);
    if (!sealed) return heldTicket(order, row);
    return {
      orderId: order.orderId,
      reference: order.reference,
      seq: row.seq,
      token: row.token,
      holderName: row.holderName,
      publicKey: sealed.publicKey,
      privateKey: sealed.privateKey,
      keyId: sealed.keyId,
      backupCode: sealed.backupCode,
      revocation: row.revocation,
      fixedQr: row.fixedQr,
    };
  }
  const privateKey = await decryptBytes(row.keyId, row.privateCiphertext);
  const backup = new TextDecoder().decode(await decryptBytes(row.keyId, row.backupCiphertext));
  return {
    orderId: order.orderId,
    reference: order.reference,
    seq: row.seq,
    token: row.token,
    holderName: row.holderName,
    publicKey: row.publicKey,
    privateKey: bytesToBase64Url(privateKey),
    keyId: row.keyId,
    backupCode: backup,
    revocation: row.revocation,
    fixedQr: row.fixedQr,
  };
}

async function loadOrder(reference: string): Promise<OrderSnap | null> {
  if (isLocalPreview()) return loadMemoryOrder(reference);
  const data = await ticketRpc<Record<string, unknown> | null>("order_for_ticket_issue", { p_reference: reference });
  if (!data || data.ok !== true) return null;
  return {
    orderId: String(data.order_id),
    reference,
    status: "paid",
    buyerName: String(data.buyer_name ?? ""),
    email: typeof data.buyer_email === "string" ? data.buyer_email : null,
    phone: typeof data.buyer_phone === "string" ? data.buyer_phone : null,
    quantity: Number(data.quantity),
    admitsCount: Number(data.admits_count),
    eventId: String(data.event_id),
    tierId: String(data.tier_id),
    title: String(data.title ?? "Event"),
    venue: String(data.venue ?? ""),
    startsAt: typeof data.starts_at === "string" ? data.starts_at : null,
    endsAt: typeof data.ends_at === "string" ? data.ends_at : null,
    fixedQr: data.fixed_qr === true,
    tierName: String(data.tier_name ?? "Ticket"),
    slug: String(data.slug ?? ""),
  };
}

function loadMemoryOrder(reference: string): OrderSnap | null {
  const current = memoryStore().status(reference);
  if (!current?.order || !current.event) return null;
  const tier = current.event.tiers.find((item) => item.id === current.order?.tierId);
  return {
    orderId: current.order.id,
    reference,
    status: current.order.status,
    buyerName: current.order.name ?? "",
    email: current.order.email ?? null,
    phone: current.order.phone ?? null,
    quantity: current.order.quantity,
    admitsCount: current.order.admitsCount,
    eventId: current.event.id,
    tierId: current.order.tierId,
    title: current.event.title,
    venue: current.event.venue,
    startsAt: current.event.startsAt,
    endsAt: current.event.endsAt,
    fixedQr: current.event.fixedQr === true,
    tierName: tier?.name ?? "Ticket",
    slug: current.event.slug,
  };
}

async function listStored(orderId: string): Promise<StoredTicket[]> {
  if (isLocalPreview()) {
    return memoryBag()
      .rows.filter((row) => row.orderId === orderId)
      .sort((a, b) => a.seq - b.seq);
  }
  const data = await ticketRpc<unknown>("list_issued_tickets", { p_order_id: orderId });
  const rows = Array.isArray(data) ? data : [];
  return rows.map(readStored);
}

async function insertRow(order: OrderSnap, row: StoredTicket): Promise<StoredTicket> {
  if (isLocalPreview()) {
    const clash = memoryBag().rows.find((item) => item.orderId === order.orderId && item.seq === row.seq);
    if (clash) return clash;
    memoryBag().rows.push({ ...row, orderId: order.orderId, reference: order.reference });
    return row;
  }
  const data = await ticketRpc<Record<string, unknown>>("insert_issued_ticket", {
    p_order_id: order.orderId,
    p_seq: row.seq,
    p_event_id: order.eventId,
    p_tier_id: order.tierId,
    p_holder_name: row.holderName,
    p_public_token: row.token,
    p_public_key: row.publicKey,
    p_private_ciphertext: row.privateCiphertext,
    p_key_id: row.keyId,
    p_backup_ciphertext: row.backupCiphertext,
    p_fixed_qr: row.fixedQr,
  });
  if (data.ok !== true) throw new Error("ticket_insert_failed");
  const hashed = await ticketRpc<Record<string, unknown>>("set_ticket_backup_hash", {
    p_token: row.token,
    p_hash: row.backupCodeHash,
  });
  if (hashed.ok !== true) throw new Error("ticket_hash_failed");
  return readStored(data);
}

function readStored(value: unknown): StoredTicket {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const token = String(row.token ?? row.public_token ?? "");
  if (token.length < 16) throw new Error("ticket_row");
  return {
    seq: Number(row.seq),
    token,
    holderName: String(row.holder_name ?? row.holderName ?? ""),
    publicKey: String(row.public_key ?? row.publicKey ?? ""),
    privateCiphertext: String(row.private_ciphertext ?? row.privateCiphertext ?? ""),
    backupCiphertext: String(row.backup_ciphertext ?? row.backupCiphertext ?? ""),
    keyId: String(row.key_id ?? row.keyId ?? ""),
    revocation: Number(row.revocation ?? 0),
    fixedQr: row.fixed_qr === true || row.fixedQr === true,
    backupCodeHash: String(row.backup_code_hash ?? row.backupCodeHash ?? ""),
  };
}

export function tokenBytes(token: string): Uint8Array | null {
  try {
    const bytes = base64UrlToBytes(token);
    return bytes.length === 16 ? bytes : null;
  } catch {
    return null;
  }
}
