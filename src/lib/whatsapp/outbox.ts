import { memoryStore } from "@/lib/checkout/memory";

import { persistWhatsappOutbox, sessionByReference } from "./remote";
import { WHATSAPP_TEMPLATES } from "./templates";

export type WaOutboxItem = {
  id: string;
  reference: string;
  template: string;
  to: string;
  body: string;
  status: "pending" | "sent";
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

export function enqueueTicketLink(input: { reference: string; to: string; title: string; path: string }) {
  if (bag().items.some((item) => item.reference === input.reference && item.template === WHATSAPP_TEMPLATES.ticketLink)) return;
  const body = `You're in for ${input.title}. Open your ticket: ${input.path}. This is not a QR code.`;
  bag().items.push({
    id: crypto.randomUUID(),
    reference: input.reference,
    template: WHATSAPP_TEMPLATES.ticketLink,
    to: input.to,
    body,
    status: "pending",
  });
  void persistWhatsappOutbox({
    reference: input.reference,
    to: input.to,
    body,
    template: WHATSAPP_TEMPLATES.ticketLink,
  }).catch(() => undefined);
}

/** Called after the existing verify/mark path. Does not issue tickets itself. */
export async function queueWhatsappTicket(reference: string) {
  const session = await sessionByReference(reference);
  if (!session) return;
  const current = memoryStore().status(reference);
  const title = session.eventTitle || current?.event?.title || "your event";
  enqueueTicketLink({ reference, to: session.phone, title, path: `/c/${reference}` });
}
