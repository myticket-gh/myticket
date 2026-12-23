import { formatCedis } from "@/lib/fees/quote";
import { validTicketName } from "@/lib/checkout/guest";
import { normalizeGhanaPhone } from "@/lib/checkout/phone";
import { allowedPaystackUrl } from "@/lib/payments/paystack";

import { paidWordAllowed } from "./guard";
import { holdEndingCopy } from "./hold";
import { enqueueTicketLink } from "./outbox";
import { type WaOutbound } from "./outbound";
import { writeSession, type WaSession } from "./session";
import { SUPPORT_CONTACT, WHATSAPP_TEMPLATES } from "./templates";

export type { WaSession };

type Tier = { id: string; name: string; pricePesewas: number; remaining: number };
type WaDate = { id: string; label: string };
type WaEvent = {
  id: string;
  slug: string;
  title: string;
  whatsappSales?: boolean;
  status: string;
  posterUrl?: string;
  dates?: WaDate[];
  tiers: Tier[];
};

export type WaDeps = {
  events: () => Promise<WaEvent[]>;
  eventByCode: (code: string) => Promise<WaEvent | null>;
  quote: (tierId: string, quantity: number) => { buyerTotalPesewas: number; free: boolean } | null;
  hold: (
    tierId: string,
    quantity: number,
  ) => Promise<{ ok: boolean; error?: unknown; orderId?: unknown; buyerTotalPesewas?: unknown; expiresAt?: unknown }>;
  pay: (orderId: string, name: string, network?: string, momoPhone?: string) => Promise<{ ok: boolean; reference?: unknown }>;
  markLocal: (reference: string) => Promise<{ ok: boolean }>;
  claim?: (tierId: string, quantity: number, name: string) => Promise<{ ok: boolean; reference?: unknown }>;
  coupon?: (orderId: string, code: string) => Promise<{ ok: boolean; buyerTotalPesewas?: number }>;
  payLink?: (orderId: string) => Promise<{ ok: boolean; authorizationUrl?: string }>;
};

export const SALES_PAUSED_TEXT =
  "Sales are paused right now. Tickets you already bought are safe. There is no waitlist in this chat.";

export async function takeTurn(
  session: WaSession | null,
  inbound: { phone: string; text: string },
  deps: WaDeps,
): Promise<{ session: WaSession; replies: string[]; messages: WaOutbound[] }> {
  const text = inbound.text.trim();
  const upper = text.toUpperCase();
  let current: WaSession = session ?? { phone: inbound.phone, optedIn: false, stopped: false, step: "consent" };

  if (upper === "STOP") {
    current = { ...current, stopped: true, optedIn: false, step: "consent" };
    return finish(current, [`Messages are off. Reply START when you want tickets again. Support: ${SUPPORT_CONTACT}`]);
  }
  if (current.stopped) {
    if (upper === "START") {
      current = { ...current, stopped: false, optedIn: true, step: "pick" };
      return finish(current, ["You're opted in. Send an event code, or reply LIST."]);
    }
    return finish(current, ["Messages are off. Reply START to buy in this chat."]);
  }
  if (upper === "HELP") {
    return finish(current, [`My Ticket support is ${SUPPORT_CONTACT}. Pay only in this official chat. Reply STOP to opt out. Reply TICKETS to resend a ticket.`]);
  }
  if (upper === "TICKETS") return resendTickets(current);
  if (!current.optedIn) {
    if (upper === "YES") {
      current = { ...current, optedIn: true };
      if (current.pendingCode) return openEvent(current, current.pendingCode, deps);
      return finish(current, ["Which event? Send the code from the event page, or reply LIST."]);
    }
    const pending = text ? text : undefined;
    current = { ...current, step: "consent", pendingCode: pending };
    return finish(current, [{
      text: "My Ticket will send ticket messages in this chat. Reply YES to continue, or STOP to opt out.",
      template: WHATSAPP_TEMPLATES.consent,
      buttons: [{ id: "yes", title: "Yes" }, { id: "stop", title: "Stop" }],
    }]);
  }
  if (upper === "LIST" || current.step === "pick") {
    if (upper !== "LIST" && current.step === "pick") return openEvent(current, text, deps);
    const events = (await deps.events()).filter((item) => item.whatsappSales !== false && item.status === "published");
    const lines = events.slice(0, 8).map((item) => `${item.slug} · ${item.title}`);
    return finish({ ...current, step: "pick" }, [{
      text: lines.length ? `Send a code:\n${lines.join("\n")}` : "No events are on sale in this chat right now.",
      template: WHATSAPP_TEMPLATES.notFound,
      list: lines.length
        ? { button: "Events", rows: events.slice(0, 10).map((item) => ({ id: item.slug, title: item.title, description: item.slug })) }
        : undefined,
    }]);
  }
  if (current.step === "date") return chooseDate(current, text, deps);
  if (current.step === "tier") return chooseTier(current, text, deps);
  if (current.step === "qty") return chooseQty(current, text, deps);
  if (current.step === "name") return chooseName(current, text, deps);
  if (current.step === "review") return chooseReview(current, text, deps);
  if (current.step === "network") return chooseNetwork(current, text, deps);
  if (current.step === "wait" || current.step === "done") return waiting(current, text, deps);
  return openEvent(current, text, deps);
}

async function resendTickets(session: WaSession) {
  if (!session.reference) return finish(session, ["I don't have a ticket in this chat yet."]);
  await enqueueTicketLink({
    reference: session.reference,
    to: session.phone,
    title: session.eventTitle ?? "your event",
    path: `/c/${session.reference}`,
    imageUrl: session.posterUrl,
    resend: true,
  });
  return finish(session, [`Your ticket: /c/${session.reference}. This is not a QR code.`]);
}

async function openEvent(session: WaSession, code: string, deps: WaDeps) {
  const event = await deps.eventByCode(code);
  if (!event || event.status === "ended" || event.status === "cancelled") {
    return finish({ ...session, step: "pick" }, ["That event isn't on sale. Check the name, or buy on the website."]);
  }
  if (event.whatsappSales === false) {
    return finish(session, [`WhatsApp sales are off for ${event.title}. Buy on the website: /e/${event.slug}`]);
  }
  const posterUrl = event.posterUrl?.startsWith("https://") ? event.posterUrl : session.posterUrl;
  const base = { ...session, eventId: event.id, eventTitle: event.title, pendingCode: event.slug, posterUrl };
  if ((event.dates?.length ?? 0) >= 2 && !session.dateId) {
    return finish({ ...base, step: "date" }, [{
      text: `${event.title}. Pick a date:\n${(event.dates ?? []).map((date) => date.label).join("\n")}`,
      template: WHATSAPP_TEMPLATES.date,
      list: {
        button: "Dates",
        rows: (event.dates ?? []).slice(0, 10).map((date) => ({ id: `date:${date.id}`, title: date.label })),
      },
    }]);
  }
  const lines = event.tiers.map((tier) => {
    const quote = deps.quote(tier.id, 1);
    const price = tier.remaining === 0 ? "Sold out" : quote ? `${formatCedis(quote.buyerTotalPesewas)} all in` : "";
    return `${tier.name} (${price}) reply tier:${tier.id}`;
  });
  return finish({ ...base, step: "tier" }, [{
    text: `${event.title}. Pick a ticket:\n${lines.join("\n")}`,
    template: WHATSAPP_TEMPLATES.review,
    list: {
      button: "Tickets",
      rows: event.tiers.slice(0, 10).map((tier) => {
        const quote = deps.quote(tier.id, 1);
        const price = tier.remaining === 0 ? "Sold out" : quote ? formatCedis(quote.buyerTotalPesewas) : "";
        return { id: `tier:${tier.id}`, title: tier.name, description: price };
      }),
    },
  }]);
}

async function chooseDate(session: WaSession, text: string, deps: WaDeps) {
  const event = session.pendingCode ? await deps.eventByCode(session.pendingCode) : null;
  const id = text.replace(/^date:/i, "");
  const date = event?.dates?.find((item) => item.id === id);
  if (!date) return finish(session, ["Reply with one of the dates."]);
  return openEvent({ ...session, dateId: date.id }, session.pendingCode ?? "", deps);
}

async function chooseTier(session: WaSession, text: string, deps: WaDeps) {
  const tierId = text.replace(/^tier:/i, "");
  const event = session.pendingCode ? await deps.eventByCode(session.pendingCode) : null;
  const tier = event?.tiers.find((item) => item.id === tierId);
  if (!tier) return finish(session, ["Reply with a ticket id, like tier:t-100."]);
  if (tier.remaining === 0) return finish(session, [`${tier.name} is sold out. Pick another ticket. A waitlist is not open in this chat yet.`]);
  return finish({ ...session, step: "qty", tierId }, [{
    text: "How many? Reply qty:1 up to qty:10.",
    template: WHATSAPP_TEMPLATES.review,
    list: {
      button: "Quantity",
      rows: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((qty) => ({ id: `qty:${qty}`, title: String(qty) })),
    },
  }]);
}

async function chooseQty(session: WaSession, text: string, deps: WaDeps) {
  const quantity = Number(text.replace(/^qty:/i, ""));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) return finish(session, ["Reply qty:1 through qty:10."]);
  const quote = session.tierId ? deps.quote(session.tierId, quantity) : null;
  if (!quote) return finish(session, ["That quantity isn't available."]);
  return finish({ ...session, step: "name", quantity }, [`${quantity} × ${formatCedis(quote.buyerTotalPesewas)} all in. What name should we put on the ticket?`]);
}

async function chooseName(session: WaSession, text: string, deps: WaDeps) {
  if (!validTicketName(text)) {
    return finish(session, ["Send the name on the ticket. Use letters or numbers, up to 60 characters."]);
  }
  if (!session.tierId || !session.quantity) return finish(session, ["Pick a ticket again."]);
  const held = await deps.hold(session.tierId, session.quantity);
  const orderId = typeof held.orderId === "string" ? held.orderId : "";
  const expiresAt = typeof held.expiresAt === "string" ? held.expiresAt : "";
  const stillHeld = expiresAt.length > 0 && new Date(expiresAt).getTime() > Date.now();
  if (!held.ok || !orderId || !stillHeld) {
    if (held.error === "sales_held") {
      return finish(session, ["New tickets aren't on sale for this event right now. A ticket you already have is still valid."]);
    }
    if (held.error === "sales_cap") {
      return finish(session, [{ text: SALES_PAUSED_TEXT, template: WHATSAPP_TEMPLATES.salesOff }]);
    }
    return finish(session, ["Those tickets are no longer held. Pick a ticket again."]);
  }
  const total = typeof held.buyerTotalPesewas === "number" ? held.buyerTotalPesewas : (deps.quote(session.tierId, session.quantity)?.buyerTotalPesewas ?? 0);
  const quote = deps.quote(session.tierId, session.quantity);
  const next = { ...session, step: "review" as const, name: text.trim(), orderId, expiresAt };
  return reviewMessage(next, total, Boolean(quote?.free));
}

function reviewMessage(session: WaSession, total: number, free: boolean) {
  const price = formatCedis(total);
  if (free) {
    return finish(session, [{
      text: `${price}. Reply CONFIRM to claim. Your tickets are held for 10 minutes. No money is taken.`,
      template: WHATSAPP_TEMPLATES.freeTicket,
      buttons: [{ id: "confirm", title: "Confirm" }],
    }]);
  }
  return finish(session, [{
    text: `${session.eventTitle ?? "This event"}: ${price} all in. Your tickets are held for 10 minutes. Reply PAY, or send a coupon code. No money has been taken so far.`,
    template: WHATSAPP_TEMPLATES.review,
    buttons: [{ id: "pay", title: "Pay" }, { id: "coupon", title: "Coupon" }],
  }]);
}

async function chooseReview(session: WaSession, text: string, deps: WaDeps) {
  const upper = text.toUpperCase();
  if (upper === "CONFIRM" && session.tierId && session.quantity && session.name && deps.claim) {
    const claimed = await deps.claim(session.tierId, session.quantity, session.name);
    const reference = typeof claimed.reference === "string" ? claimed.reference : "";
    if (!claimed.ok || !reference) return finish(session, ["That free ticket could not be claimed."]);
    await enqueueTicketLink({ reference, to: session.phone, title: session.eventTitle ?? "your event", path: `/c/${reference}`, imageUrl: session.posterUrl });
    return finish({ ...session, step: "done", reference }, [`You're in. Open your ticket: /c/${reference}`]);
  }
  if (upper === "PAY") {
    return finish({ ...session, step: "network" }, [{
      text: "Which network? Reply MTN, Telecel, or AT Money. Or send a different MoMo number first, like 0244000000. The prompt goes to that number.",
      template: WHATSAPP_TEMPLATES.network,
      buttons: [{ id: "mtn", title: "MTN" }, { id: "telecel", title: "Telecel" }, { id: "at", title: "AT Money" }],
    }]);
  }
  if (upper === "COUPON") return finish(session, ["Send the coupon code. Or reply PAY to continue without one."]);
  if (session.orderId && deps.coupon && text && upper !== "CONFIRM") {
    const saved = await deps.coupon(session.orderId, text);
    if (!saved.ok || typeof saved.buyerTotalPesewas !== "number") {
      return finish(session, ["That coupon was not accepted. Reply PAY to continue without it. No money has been taken so far."]);
    }
    return reviewMessage(session, saved.buyerTotalPesewas, saved.buyerTotalPesewas === 0);
  }
  return finish(session, ["Reply PAY to continue. No money has been taken so far."]);
}

async function chooseNetwork(session: WaSession, text: string, deps: WaDeps) {
  const phone = normalizeGhanaPhone(text);
  if (phone) {
    return finish({ ...session, momoPhone: phone }, ["That number will get the prompt. Reply MTN, Telecel, or AT Money."]);
  }
  const network = text.toLowerCase().replace(/\s+/g, "");
  if (!session.orderId || !session.name) return finish(session, ["Start again from the ticket type."]);
  if (network !== "mtn" && network !== "telecel" && network !== "at" && network !== "atmoney") {
    return finish(session, ["Reply MTN, Telecel, or AT Money."]);
  }
  const paid = await deps.pay(session.orderId, session.name, network, session.momoPhone);
  const reference = typeof paid.reference === "string" ? paid.reference : "";
  if (!paid.ok || !reference) return finish(session, ["The payment could not be started. No money has been taken so far."]);
  const paidHint = paidWordAllowed()
    ? "This is a test payment on this computer until Paystack keys are set. No money moves. Reply PAID to mark the test payment successful, or LINK to pay on the website."
    : "Reply LINK to pay on the website. No money moves until you approve it there.";
  return finish(
    { ...session, step: "wait", reference },
    [`Approve the prompt on your phone. ${paidHint}`],
  );
}

async function waiting(session: WaSession, text: string, deps: WaDeps) {
  const upper = text.toUpperCase();
  if (upper === "LINK") return payLink(session, deps);
  if (paidWordAllowed() && (upper === "DECLINED" || upper === "TIMEOUT")) {
    return finish(session, ["No money was taken. The prompt was not approved. Reply PAY to try again, or LINK."]);
  }
  if (paidWordAllowed() && (upper === "INSUFFICIENT" || upper === "NO FUNDS")) {
    return finish({ ...session, step: "network" }, ["There wasn't enough money. No money was taken, and the hold is still here. Send another MoMo number, or reply LINK."]);
  }
  if (upper !== "PAID" || !session.reference || !paidWordAllowed()) {
    const waiting = paidWordAllowed()
      ? "Still waiting. Reply PAID for this test payment, or LINK to pay on the website. No money has been taken so far."
      : "Still waiting. Reply LINK to pay on the website. No money has been taken so far.";
    return finish(session, [waiting]);
  }
  const marked = await deps.markLocal(session.reference);
  if (!marked.ok) return finish(session, ["That test payment could not be completed."]);
  return finish({ ...session, step: "done" }, [`You're in. Open your ticket: /c/${session.reference}`]);
}

async function payLink(session: WaSession, deps: WaDeps) {
  if (!deps.payLink || !session.orderId) {
    return finish(session, ["The website payment link is not ready. No money has been taken so far."]);
  }
  const linked = await deps.payLink(session.orderId);
  const url = linked.ok && linked.authorizationUrl && allowedPaystackUrl(linked.authorizationUrl) ? linked.authorizationUrl : "";
  if (!url) return finish(session, ["The website payment link is not ready. No money has been taken so far."]);
  return finish(session, [
    { text: `Pay on the Paystack test page: ${url}`, template: WHATSAPP_TEMPLATES.payLink },
    { text: "Open the test checkout.", template: WHATSAPP_TEMPLATES.payLink, cta: { displayText: "Pay now", url } },
  ]);
}

function finish(session: WaSession, pieces: Array<string | WaOutbound>) {
  const warned = holdEndingCopy(session.expiresAt, Date.now(), Boolean(session.holdWarned));
  const next = warned ? { ...session, holdWarned: true } : session;
  const messages: WaOutbound[] = pieces.map((piece) =>
    typeof piece === "string" ? { text: piece, template: WHATSAPP_TEMPLATES.review } : piece,
  );
  if (warned) messages.unshift({ text: warned, template: WHATSAPP_TEMPLATES.holdEnding });
  writeSession(next);
  return { session: next, replies: messages.map((message) => message.text), messages };
}
