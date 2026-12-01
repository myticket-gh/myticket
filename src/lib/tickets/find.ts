import { createHash } from "node:crypto";

import { guestPhone } from "@/lib/checkout/guest";
import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { enqueueNotice } from "@/lib/whatsapp/outbox";
import { WHATSAPP_TEMPLATES } from "@/lib/whatsapp/templates";

import { ticketRpc } from "./db";
import { appOrigin, ticketEmails } from "./mail";

export const FIND_MESSAGE = "If we have tickets for that contact, we sent a code.";

type Recovery = { contact: string; hash: string; channel: string; expires: number; tries: number };

function codes(): Recovery[] {
  const g = globalThis as typeof globalThis & { __myticketRecovery?: Recovery[] };
  if (!g.__myticketRecovery) g.__myticketRecovery = [];
  return g.__myticketRecovery;
}

export function resetRecoveryCodes() {
  const g = globalThis as typeof globalThis & { __myticketRecovery?: Recovery[] };
  g.__myticketRecovery = [];
}

export function normalizeContact(raw: string, channel: "email" | "whatsapp"): string | null {
  const value = raw.trim();
  if (value.length < 3 || value.length > 120) return null;
  if (channel === "email") {
    const email = value.toLowerCase();
    if (!email.includes("@") || email.startsWith("@") || !email.includes(".")) return null;
    return email;
  }
  return guestPhone(value);
}

export async function requestTicketCode(contact: string, channel: "email" | "whatsapp"): Promise<void> {
  if (!(await contactHasTickets(contact))) return;
  const code = sixDigits();
  const hash = codeHash(code);
  if (isLocalPreview()) {
    const now = Date.now();
    for (const row of codes()) {
      if (row.contact === contact) row.expires = now;
    }
    codes().push({ contact, hash, channel, expires: now + 10 * 60 * 1000, tries: 0 });
  } else {
    const saved = await ticketRpc<{ ok?: boolean }>("save_recovery_code", {
      p_contact: contact,
      p_channel: channel,
      p_code_hash: hash,
    });
    if (saved?.ok !== true) throw new Error("recovery_save_failed");
  }
  await deliverCode(contact, channel, code);
}

export async function checkTicketCode(contact: string, code: string): Promise<{ ok: true; links: string[] } | { ok: false }> {
  if (!/^\d{6}$/.test(code)) return { ok: false };
  const hash = codeHash(code);
  if (isLocalPreview()) {
    const row = codes()
      .filter((item) => item.contact === contact && item.expires > Date.now())
      .sort((a, b) => b.expires - a.expires)[0];
    if (!row || row.tries >= 5) return { ok: false };
    const left = Buffer.from(row.hash);
    const right = Buffer.from(hash);
    if (left.length !== right.length || !timingSafeEqual(left, right)) {
      row.tries += 1;
      return { ok: false };
    }
    row.expires = Date.now();
    return { ok: true, links: memoryLinks(contact) };
  }
  const matched = await ticketRpc<{ ok?: boolean; links?: string[] }>("match_recovery_code", {
    p_contact: contact,
    p_code_hash: hash,
  });
  if (matched?.ok !== true || !Array.isArray(matched.links)) return { ok: false };
  return { ok: true, links: matched.links.map((reference) => `/c/${reference}`) };
}

function sixDigits(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const view = new DataView(bytes.buffer);
  return String(view.getUint32(0) % 1_000_000).padStart(6, "0");
}

function codeHash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function timingSafeEqual(left: Buffer, right: Buffer): boolean {
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index];
  return diff === 0;
}

async function contactHasTickets(contact: string): Promise<boolean> {
  if (isLocalPreview()) return memoryLinks(contact).length > 0;
  return (await ticketRpc<boolean>("contact_has_tickets", { p_contact: contact })) === true;
}

function memoryLinks(contact: string): string[] {
  const links: string[] = [];
  for (const order of memoryStore().orders) {
    if (order.status !== "paid") continue;
    const email = order.email?.toLowerCase() ?? "";
    if (order.phone !== contact && email !== contact) continue;
    const payment = memoryStore().payments.find((item) => item.orderId === order.id && item.status === "verified");
    links.push(`/c/${payment?.reference ?? `free_${order.id}`}`);
  }
  return links;
}

async function deliverCode(contact: string, channel: "email" | "whatsapp", code: string): Promise<void> {
  const text = `Your My Ticket code is ${code}. It expires in 10 minutes.`;
  if (channel === "whatsapp") {
    if (isLocalPreview()) {
      await enqueueNotice({ to: contact, body: text, template: WHATSAPP_TEMPLATES.recovery });
      return;
    }
    await ticketRpc("enqueue_outbox", {
      p_channel: "whatsapp",
      p_template: WHATSAPP_TEMPLATES.recovery,
      p_payload: { to: contact, body: text, reference: "", order_id: `find:${contact}` },
    });
    return;
  }
  const subject = "Your My Ticket code";
  const body = `${text}\nOpen ${appOrigin()}/find and enter it there.`;
  if (isLocalPreview()) {
    ticketEmails().push({
      id: crypto.randomUUID(),
      orderId: `find:${contact}`,
      template: "ticket_recovery",
      to: contact,
      subject,
      text: body,
      status: "pending",
    });
    return;
  }
  await ticketRpc("enqueue_outbox", {
    p_channel: "email",
    p_template: "ticket_recovery",
    p_payload: { to: contact, subject, text: body, order_id: `find:${contact}` },
  });
}
