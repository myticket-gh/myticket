import { memoryStore } from "@/lib/checkout/memory";

import { type WaOutbound } from "./outbound";
import { persistWhatsappOutbox, sessionByReference } from "./remote";
import { WHATSAPP_TEMPLATES } from "./templates";

export type WaOutboxItem = {
  id: string;
  reference: string;
  template: string;
  to: string;
  body: string;
  status: "pending" | "sent";
  imageUrl?: string;
  message?: WaOutbound;
  inboundId?: string;
};

type Bag = { items: WaOutboxItem[] };

function bag(): Bag {
  const g = globalThis as typeof globalThis & { __myticketWaOutbox?: Bag };
  if (!g.__myticketWaOutbox) g.__myticketWaOutbox = { items: [] };
  return g.__myticketWaOutbox;
}

export function resetWhatsappOutbox() {
  bag().items = [];
}

export function outboxForReference(reference: string): WaOutboxItem[] {
  return bag().items.filter((item) => item.reference === reference);
}

export function pendingWhatsappOutbox(): WaOutboxItem[] {
  return bag().items.filter((item) => item.status === "pending");
}

export function markWhatsappOutboxSent(id: string) {
  const item = bag().items.find((row) => row.id === id);
  if (item) item.status = "sent";
}

export async function enqueueTicketLink(input: {
  reference: string;
  to: string;
  title: string;
  path: string;
  imageUrl?: string;
  resend?: boolean;
}) {
  const template = input.resend ? WHATSAPP_TEMPLATES.ticketsResend : WHATSAPP_TEMPLATES.ticketLink;
  if (!input.resend && bag().items.some((item) => item.reference === input.reference && item.template === template)) return;
  const body = input.resend
    ? `Your ticket: ${input.path}. This is not a QR code.`
    : `You're in for ${input.title}. Open your ticket: ${input.path}. Open it once before you leave home. This is not a QR code.`;
  const imageUrl = input.imageUrl?.startsWith("https://") ? input.imageUrl : undefined;
  const message: WaOutbound = { text: body, template, ...(imageUrl ? { imageUrl } : {}) };
  bag().items.push({
    id: crypto.randomUUID(),
    reference: input.reference,
    template,
    to: input.to,
    body,
    status: "pending",
    imageUrl,
    message,
  });
  await persistWhatsappOutbox({ reference: input.reference, to: input.to, body, template }).catch(() => undefined);
}

/** One set of replies per inbound message id. A retry of that id does not queue them again. */
export async function enqueueReplies(inboundId: string, to: string, messages: WaOutbound[]) {
  if (bag().items.some((item) => item.inboundId === inboundId)) return;
  for (const message of messages) {
    bag().items.push({
      id: crypto.randomUUID(),
      reference: "",
      template: message.template,
      to,
      body: message.text,
      status: "pending",
      inboundId,
      message,
    });
  }
}

export async function enqueueNotice(input: { to: string; body: string; template: string }) {
  const message: WaOutbound = { text: input.body, template: input.template };
  bag().items.push({
    id: crypto.randomUUID(),
    reference: "",
    template: input.template,
    to: input.to,
    body: input.body,
    status: "pending",
    message,
  });
  await persistWhatsappOutbox({ reference: "", to: input.to, body: input.body, template: input.template }).catch(() => undefined);
}

/** Called after the existing verify/mark path. Does not issue tickets itself. */
export async function queueWhatsappTicket(reference: string) {
  const session = await sessionByReference(reference);
  if (!session) return;
  const current = memoryStore().status(reference);
  const title = session.eventTitle || current?.event?.title || "your event";
  await enqueueTicketLink({
    reference,
    to: session.phone,
    title,
    path: `/c/${reference}`,
    imageUrl: session.posterUrl,
  });
}
