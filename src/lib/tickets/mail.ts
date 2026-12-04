import { isLocalPreview } from "@/lib/checkout/memory";

import { ticketRpc } from "./db";
import type { IssuedTicket, OrderSnap } from "./issue-types";
import { googleSaveUrl } from "./wallet";

export type TicketEmail = {
  id: string;
  orderId: string;
  template: string;
  to: string;
  subject: string;
  text: string;
  status: "pending" | "leased" | "sent" | "dead";
  leaseOwner?: string;
  leaseExpires?: number;
  tries?: number;
  nextTryAt?: number;
  lastError?: string | null;
};

type Bag = { emails: TicketEmail[] };

function bag(): Bag {
  const g = globalThis as typeof globalThis & { __myticketTicketMail?: Bag };
  if (!g.__myticketTicketMail) g.__myticketTicketMail = { emails: [] };
  return g.__myticketTicketMail;
}

export function resetTicketMail() {
  bag().emails = [];
}

export function ticketEmails(): TicketEmail[] {
  return bag().emails;
}

export function appOrigin(): string {
  const raw = process.env.APP_ORIGIN?.trim() || "https://myticket.gh";
  if (!raw.startsWith("https://")) return "https://myticket.gh";
  return raw.replace(/\/$/, "");
}

export async function confirmationEmail(order: OrderSnap, tickets: IssuedTicket[]): Promise<{ subject: string; text: string } | null> {
  if (!order.email) return null;
  const when = order.startsAt ? new Date(order.startsAt).toUTCString() : "Time on the ticket page";
  const link = `${appOrigin()}/c/${order.reference}`;
  const lines = [
    order.title,
    when,
    order.venue,
    order.tierName,
    `Order ${order.reference}`,
    `Open your ticket: ${link}`,
    "Open your ticket once while you have internet, before you leave home, so it works offline at the gate.",
    "Add the ticket page to your home screen so it stays on your phone.",
    "",
    ...tickets.map((ticket) => `${ticket.holderName}: ${ticket.backupCode}`),
  ];
  const first = tickets[0];
  if (first) {
    const google = await googleSaveUrl({
      token: first.token,
      holderName: first.holderName,
      privateKey: Buffer.from(first.privateKey, "base64url"),
      revocation: first.revocation,
      title: order.title,
      venue: order.venue,
      startsAt: order.startsAt,
      endsAt: order.endsAt,
      eventId: order.eventId,
    });
    if (google) lines.push("", `Add to Google Wallet: ${google}`);
  }
  return { subject: `Your ticket for ${order.title}`, text: lines.join("\n") };
}

export async function enqueueTicketEmail(order: OrderSnap, tickets: IssuedTicket[]): Promise<void> {
  const message = await confirmationEmail(order, tickets);
  if (!message || !order.email) return;
  if (isLocalPreview()) {
    if (bag().emails.some((email) => email.orderId === order.orderId && email.template === "ticket_confirmation")) return;
    bag().emails.push({
      id: crypto.randomUUID(),
      orderId: order.orderId,
      template: "ticket_confirmation",
      to: order.email,
      subject: message.subject,
      text: message.text,
      status: "pending",
    });
    return;
  }
  await ticketRpc("enqueue_outbox", {
    p_channel: "email",
    p_template: "ticket_confirmation",
    p_payload: {
      order_id: order.orderId,
      to: order.email,
      subject: message.subject,
      text: message.text,
      reference: order.reference,
    },
  });
}

export async function deliverTicketEmail(): Promise<number> {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM) return 0;
  if (isLocalPreview()) return deliverMemory();
  return deliverSql();
}

function permanentEmailFailure(error: string | null): boolean {
  if (!error || error === "malformed_payload") return error === "malformed_payload";
  const code = /^(\d{3})/.exec(error)?.[1];
  if (!code) return false;
  const status = Number(code);
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

async function deliverMemory(): Promise<number> {
  const now = Date.now();
  const owner = crypto.randomUUID();
  const claimed = bag().emails.filter((email) => {
    if (email.status === "dead" || email.status === "sent") return false;
    if (email.status === "pending") return email.nextTryAt == null || email.nextTryAt <= now;
    return (email.leaseExpires ?? 0) <= now;
  });
  for (const email of claimed) {
    email.status = "leased";
    email.leaseOwner = owner;
    email.leaseExpires = now + 60_000;
  }
  let sent = 0;
  for (const email of claimed) {
    let result: { ok: boolean; error: string | null };
    try {
      result = await sendResend(email);
    } catch (error) {
      const name = error instanceof Error ? error.name : "Error";
      result = { ok: false, error: `send_exception ${name}`.slice(0, 200) };
    }
    if (email.leaseOwner !== owner) continue;
    if (result.ok) {
      email.status = "sent";
      email.leaseOwner = undefined;
      email.leaseExpires = undefined;
      sent += 1;
      continue;
    }
    const tries = (email.tries ?? 0) + 1;
    email.tries = tries;
    email.lastError = result.error;
    email.leaseOwner = undefined;
    email.leaseExpires = undefined;
    if (tries >= 5 || permanentEmailFailure(result.error)) {
      email.status = "dead";
      email.nextTryAt = undefined;
    } else {
      email.status = "pending";
      email.nextTryAt = now + 2 ** tries * 60_000;
    }
  }
  return sent;
}

async function deliverSql(): Promise<number> {
  const owner = crypto.randomUUID();
  const data = await ticketRpc<unknown>("claim_email_outbox", { p_limit: 20, p_owner: owner });
  const rows = Array.isArray(data) ? data : [];
  let sent = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as { id?: string; payload?: { to?: string; subject?: string; text?: string } };
    const id = record.id ?? "";
    const payload = record.payload;
    if (!id || !payload?.to || !payload.subject || !payload.text) {
      if (id) await ticketRpc("finish_email_outbox", { p_id: id, p_ok: false, p_owner: owner, p_error: "malformed_payload" });
      continue;
    }
    let result: { ok: boolean; error: string | null } = { ok: false, error: "send_exception Error" };
    try {
      result = await sendResend({ to: payload.to, subject: payload.subject, text: payload.text });
    } catch (error) {
      const name = error instanceof Error ? error.name : "Error";
      result = { ok: false, error: `send_exception ${name}`.slice(0, 200) };
    }
    await ticketRpc("finish_email_outbox", {
      p_id: id,
      p_ok: result.ok,
      p_owner: owner,
      p_error: result.error,
    });
    if (result.ok) sent += 1;
  }
  return sent;
}

async function sendResend(message: { to: string; subject: string; text: string }): Promise<{ ok: boolean; error: string | null }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!key || !from) return { ok: false, error: "send_exception" };
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text }),
  });
  if (response.ok) return { ok: true, error: null };
  let name = "resend_error";
  try {
    const json = (await response.json()) as { name?: unknown };
    if (typeof json.name === "string" && /^[A-Za-z0-9_]+$/.test(json.name)) name = json.name;
  } catch {
    name = "resend_error";
  }
  return { ok: false, error: `${response.status} ${name}`.slice(0, 200) };
}
