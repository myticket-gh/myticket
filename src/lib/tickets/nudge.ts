import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { enqueueNotice } from "@/lib/whatsapp/outbox";
import { WHATSAPP_TEMPLATES } from "@/lib/whatsapp/templates";

import { ticketRpc } from "./db";
import { ticketEmails } from "./mail";

const nudged = new Set<string>();

export function resetNudges() {
  nudged.clear();
}

export async function queueDayOfNudges(now = new Date()): Promise<number> {
  if (isLocalPreview()) return queueMemory(now);
  const count = await ticketRpc<number>("queue_day_of_nudges", {});
  return Number(count ?? 0);
}

function accraDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Accra",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

async function queueMemory(now: Date): Promise<number> {
  const today = accraDay(now);
  let count = 0;
  for (const order of memoryStore().orders) {
    if (order.status !== "paid" || nudged.has(order.id)) continue;
    const event = memoryStore().events.find((item) => item.id === order.eventId);
    if (!event?.startsAt || accraDay(new Date(event.startsAt)) !== today) continue;
    const payment = memoryStore().payments.find((item) => item.orderId === order.id && item.status === "verified");
    const reference = payment?.reference ?? `free_${order.id}`;
    const body = `Today is ${event.title}. Open your ticket once while you have internet: /c/${reference}. This is not a QR code.`;
    nudged.add(order.id);
    if (order.email) {
      ticketEmails().push({
        id: crypto.randomUUID(),
        orderId: order.id,
        template: "day_of_nudge",
        to: order.email,
        subject: `Today: ${event.title}`,
        text: `${body} Add the ticket page to your home screen so it stays on your phone.`,
        status: "pending",
      });
      count += 1;
    }
    if (order.phone) {
      await enqueueNotice({ to: order.phone, body, template: WHATSAPP_TEMPLATES.dayOf });
      count += 1;
    }
  }
  return count;
}
