import { formatCedis } from "@/lib/fees/quote";
import { validTicketName } from "@/lib/checkout/guest";

import { enqueueTicketLink } from "./outbox";
import { writeSession, type WaSession } from "./session";

export type { WaSession };
import { SUPPORT_NUMBER } from "./templates";

type Tier = { id: string; name: string; pricePesewas: number; remaining: number };
type WaEvent = {
  id: string;
  slug: string;
  title: string;
  whatsappSales?: boolean;
  status: string;
  tiers: Tier[];
};

export type WaDeps = {
  events: () => Promise<WaEvent[]>;
  eventByCode: (code: string) => Promise<WaEvent | null>;
  quote: (tierId: string, quantity: number) => { buyerTotalPesewas: number; free: boolean } | null;
  hold: (tierId: string, quantity: number) => Promise<{ ok: boolean; orderId?: unknown; buyerTotalPesewas?: unknown }>;
  pay: (orderId: string, name: string, network?: string) => Promise<{ ok: boolean; reference?: unknown }>;
  markLocal: (reference: string) => Promise<{ ok: boolean }>;
  claim?: (tierId: string, quantity: number, name: string) => Promise<{ ok: boolean; reference?: unknown }>;
};

export async function takeTurn(
  session: WaSession | null,
  inbound: { phone: string; text: string },
  deps: WaDeps,
): Promise<{ session: WaSession; replies: string[] }> {
  const text = inbound.text.trim();
  const upper = text.toUpperCase();
  let current: WaSession = session ?? { phone: inbound.phone, optedIn: false, stopped: false, step: "consent" };

  if (upper === "STOP") {
    current = { ...current, stopped: true, optedIn: false, step: "consent" };
    return finish(current, [`Messages are off. Reply START when you want tickets again. Support: ${SUPPORT_NUMBER}`]);
  }
  if (current.stopped) {
    if (upper === "START") {
      current = { ...current, stopped: false, optedIn: true, step: "pick" };
      return finish(current, ["You're opted in. Send an event code, or reply LIST."]);
    }
    return finish(current, ["Messages are off. Reply START to buy in this chat."]);
  }
  if (upper === "HELP") {
    return finish(current, [`My Ticket support is ${SUPPORT_NUMBER}. Pay only in this official chat. Reply STOP to opt out.`]);
  }
  if (!current.optedIn) {
    if (upper === "YES") {
      current = { ...current, optedIn: true };
      if (current.pendingCode) return openEvent(current, current.pendingCode, deps);
      return finish(current, ["Which event? Send the code from the event page, or reply LIST."]);
    }
    const pending = text ? text : undefined;
    current = { ...current, step: "consent", pendingCode: pending };
    return finish(current, ["My Ticket will send ticket messages in this chat. Reply YES to continue, or STOP to opt out."]);
  }
  if (upper === "LIST" || current.step === "pick") {
    if (upper !== "LIST" && current.step === "pick") return openEvent(current, text, deps);
    const events = (await deps.events()).filter((item) => item.whatsappSales !== false && item.status === "published");
    const lines = events.slice(0, 8).map((item) => `${item.slug} · ${item.title}`);
    return finish({ ...current, step: "pick" }, [lines.length ? `Send a code:\n${lines.join("\n")}` : "No events are on sale in this chat right now."]);
  }
  if (current.step === "tier") return chooseTier(current, text, deps);
  if (current.step === "qty") return chooseQty(current, text, deps);
  if (current.step === "name") return chooseName(current, text, deps);
  if (current.step === "review") return chooseReview(current, text, deps);
  if (current.step === "network") return chooseNetwork(current, text, deps);
  if (current.step === "wait" || current.step === "done") return waiting(current, text, deps);
  return openEvent(current, text, deps);
}

async function openEvent(session: WaSession, code: string, deps: WaDeps) {
  const event = await deps.eventByCode(code);
  if (!event || event.status === "ended" || event.status === "cancelled") {
    return finish({ ...session, step: "pick" }, ["That event isn't on sale. Check the name, or buy on the website."]);
  }
  if (event.whatsappSales === false) {
    return finish(session, [`WhatsApp sales are off for ${event.title}. Buy on the website: /e/${event.slug}`]);
  }
  const lines = event.tiers.map((tier) => {
    const quote = deps.quote(tier.id, 1);
    const price = tier.remaining === 0 ? "Sold out" : quote ? `${formatCedis(quote.buyerTotalPesewas)} all in` : "";
    return `${tier.name} (${price}) reply tier:${tier.id}`;
  });
  return finish(
    { ...session, step: "tier", eventId: event.id, eventTitle: event.title, pendingCode: event.slug },
    [`${event.title}. Pick a ticket:\n${lines.join("\n")}`],
  );
}

async function chooseTier(session: WaSession, text: string, deps: WaDeps) {
  const tierId = text.replace(/^tier:/i, "");
  const event = session.pendingCode ? await deps.eventByCode(session.pendingCode) : null;
  const tier = event?.tiers.find((item) => item.id === tierId);
  if (!tier) return finish(session, ["Reply with a ticket id, like tier:t-100."]);
  if (tier.remaining === 0) return finish(session, [`${tier.name} is sold out. Pick another ticket. A waitlist is not open in this chat yet.`]);
  return finish({ ...session, step: "qty", tierId }, ["How many? Reply qty:1 up to qty:10."]);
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
  if (!held.ok || !orderId) return finish(session, ["Those tickets are no longer held. Pick a ticket again."]);
  const total = typeof held.buyerTotalPesewas === "number" ? held.buyerTotalPesewas : (deps.quote(session.tierId, session.quantity)?.buyerTotalPesewas ?? 0);
  const quote = deps.quote(session.tierId, session.quantity);
  const next = { ...session, step: "review" as const, name: text.trim(), orderId };
  const price = formatCedis(total);
  if (quote?.free) return finish(next, [`${price}. Reply CONFIRM to claim. Your tickets are held for 10 minutes. No money is taken.`]);
  return finish(next, [`${session.eventTitle ?? "This event"}: ${price} all in. Your tickets are held for 10 minutes. Reply PAY. No money has been taken so far.`]);
}

async function chooseReview(session: WaSession, text: string, deps: WaDeps) {
  const upper = text.toUpperCase();
  if (upper === "CONFIRM" && session.tierId && session.quantity && session.name && deps.claim) {
    const claimed = await deps.claim(session.tierId, session.quantity, session.name);
    const reference = typeof claimed.reference === "string" ? claimed.reference : "";
    if (!claimed.ok || !reference) return finish(session, ["That free ticket could not be claimed."]);
    enqueueTicketLink({ reference, to: session.phone, title: session.eventTitle ?? "your event", path: `/c/${reference}` });
    return finish({ ...session, step: "done", reference }, [`You're in. Open your ticket: /c/${reference}`]);
  }
  if (upper === "PAY") return finish({ ...session, step: "network" }, ["Which network? Reply MTN, Telecel, or AT Money. The prompt goes to this chat's number."]);
  return finish(session, ["Reply PAY to continue. No money has been taken so far."]);
}

async function chooseNetwork(session: WaSession, text: string, deps: WaDeps) {
  const network = text.toLowerCase().replace(/\s+/g, "");
  if (!session.orderId || !session.name) return finish(session, ["Start again from the ticket type."]);
  if (network !== "mtn" && network !== "telecel" && network !== "at" && network !== "atmoney") {
    return finish(session, ["Reply MTN, Telecel, or AT Money."]);
  }
  const paid = await deps.pay(session.orderId, session.name, network);
  const reference = typeof paid.reference === "string" ? paid.reference : "";
  if (!paid.ok || !reference) return finish(session, ["The payment could not be started. No money has been taken so far."]);
  return finish(
    { ...session, step: "wait", reference },
    ["Approve the prompt on your phone. This is a test payment on this computer until Paystack keys are set. No money moves. Reply PAID to mark the test payment successful, or LINK to pay on the website."],
  );
}

async function waiting(session: WaSession, text: string, deps: WaDeps) {
  if (text.toUpperCase() !== "PAID" || !session.reference) {
    return finish(session, ["Still waiting. Reply PAID for this test payment, or LINK to pay on the website. No money has been taken so far."]);
  }
  const marked = await deps.markLocal(session.reference);
  if (!marked.ok) return finish(session, ["That test payment could not be completed."]);
  return finish({ ...session, step: "done" }, [`You're in. Open your ticket: /c/${session.reference}`]);
}

function finish(session: WaSession, replies: string[]) {
  writeSession(session);
  return { session, replies };
}
