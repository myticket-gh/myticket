import { NextResponse } from "next/server";

import { claimFree, placeHold, simulateLocalPayment, startPayment } from "@/lib/checkout/server";
import { memoryStore } from "@/lib/checkout/memory";
import { quoteOrder } from "@/lib/fees/quote";
import { allowAction } from "@/lib/rate-limit/memory";
import { readWhatsappMessages } from "@/lib/whatsapp/inbound";
import {
  acceptWhatsappInbox,
  loadWhatsappCatalogue,
  loadWhatsappSession,
  saveWhatsappSession,
  whatsappRateOk,
  type CatalogueEvent,
} from "@/lib/whatsapp/remote";
import { whatsappSignatureOk } from "@/lib/whatsapp/signature";
import { takeTurn } from "@/lib/whatsapp/turn";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (mode !== "subscribe" || !challenge || !(await sameSecret(token ?? "", expected ?? ""))) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return new NextResponse(challenge, { status: 200 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  const ok = await whatsappSignatureOk(raw, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET);
  if (!ok) return NextResponse.json({ ok: false }, { status: 401 });

  let payload: unknown = {};
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const messages = readWhatsappMessages(payload);
  let replay = false;
  for (const message of messages) {
    if (!allowedPhone(message.from)) continue;
    if (!allowAction(`whatsapp:${message.from}`, 20, 10 * 60 * 1000)) continue;
    if (!(await whatsappRateOk(message.from))) continue;
    if ((await acceptWhatsappInbox(message.id, { from: message.from })) === "replay") {
      replay = true;
      continue;
    }
    const existing = await loadWhatsappSession(message.from);
    const next = await takeTurn(existing, { phone: message.from, text: message.text }, depsFor(message.from));
    await saveWhatsappSession(next.session);
  }
  return NextResponse.json({ ok: true, replay });
}

function allowedPhone(phone: string): boolean {
  const list = process.env.WHATSAPP_TEST_ALLOWLIST?.split(",").map((item) => item.replace(/\D/g, "")).filter(Boolean);
  if (!list || list.length === 0) return true;
  return list.includes(phone.replace(/\D/g, ""));
}

function memoryEvents(): CatalogueEvent[] {
  return memoryStore()
    .events.filter((event) => event.status === "published")
    .map((event) => memoryStore().getEvent(event.slug))
    .filter((event): event is NonNullable<typeof event> => Boolean(event && !event.privateLocked))
    .map((event) => ({
      id: event.id,
      slug: event.slug,
      title: event.title,
      whatsappSales: event.whatsappSales,
      status: event.status,
      tiers: event.tiers.map((tier) => ({
        id: tier.id,
        name: tier.name,
        pricePesewas: tier.pricePesewas,
        admitsCount: tier.admitsCount,
        remaining: tier.remaining,
      })),
    }));
}

function depsFor(phone: string) {
  const e164 = phone.startsWith("+") ? phone : `+${phone.replace(/\D/g, "")}`;
  let known: CatalogueEvent[] = [];
  const remember = (events: CatalogueEvent[]) => {
    known = events;
  };
  const tierOf = (tierId: string) => known.flatMap((event) => event.tiers).find((tier) => tier.id === tierId);
  const eventOf = (tierId: string) => known.find((event) => event.tiers.some((tier) => tier.id === tierId));
  return {
    async events() {
      const remote = await loadWhatsappCatalogue();
      const list = (remote ?? memoryEvents()).filter((event) => event.whatsappSales && event.status === "published");
      remember(list);
      return list;
    },
    async eventByCode(code: string) {
      const remote = await loadWhatsappCatalogue();
      const list = remote ?? memoryEvents();
      remember(list);
      const needle = code.trim().toLowerCase();
      return list.find((event) => event.slug === needle || event.title.toLowerCase().includes(needle)) ?? null;
    },
    quote(tierId: string, quantity: number) {
      const tier = tierOf(tierId);
      if (!tier) return null;
      return quoteOrder([{ unitPricePesewas: tier.pricePesewas, quantity, admitsCount: tier.admitsCount }]);
    },
    hold(tierId: string, quantity: number) {
      return placeHold({
        eventId: eventOf(tierId)?.id ?? "",
        tierId,
        quantity,
        idempotencyKey: `wa-hold-${phone}-${tierId}-${quantity}`,
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    pay(orderId: string, name: string, network?: string) {
      const picked = network === "telecel" ? "telecel" : network === "at" || network === "atmoney" ? "at" : "mtn";
      return startPayment({
        orderId,
        idempotencyKey: `wa-pay-${orderId}`,
        channel: "momo",
        network: picked,
        name,
        phone: e164,
        email: process.env.WHATSAPP_CHARGE_EMAIL || "buyer@messages.myticket.test",
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    claim(tierId: string, quantity: number, name: string) {
      return claimFree({
        eventId: eventOf(tierId)?.id ?? "",
        tierId,
        quantity,
        name,
        phone: e164,
        phoneAgain: e164,
        idempotencyKey: `wa-free-${phone}-${tierId}-${quantity}`,
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    markLocal(reference: string) {
      return simulateLocalPayment(reference);
    },
  };
}

async function sameSecret(given: string, expected: string): Promise<boolean> {
  if (!given || !expected) return false;
  const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const left = await digest(given);
  const right = await digest(expected);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}
