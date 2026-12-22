import { getCloudflareContext } from "@opennextjs/cloudflare";
import { after, NextResponse } from "next/server";

import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { checkoutLinkForOrder, claimFree, placeHold, redeemCoupon, simulateLocalPayment, startPayment } from "@/lib/checkout/server";
import { isConfigMissing, readWhatsappAppSecret, readWhatsappChargeEmail, readWhatsappVerifyToken } from "@/lib/env/myticket";
import { quoteOrder } from "@/lib/fees/quote";
import { allowAction } from "@/lib/rate-limit/memory";
import { readWebhookBody } from "@/lib/whatsapp/body";
import { deliverWhatsappOutbox } from "@/lib/whatsapp/deliver";
import { readWhatsappMessages } from "@/lib/whatsapp/inbound";
import {
  acceptWhatsappInbox,
  claimWhatsappSession,
  enqueueWhatsappReplies,
  loadWhatsappCatalogue,
  notifyWhatsappRateLimit,
  releaseWhatsappInbox,
  saveWhatsappSession,
  whatsappRateOk,
  type CatalogueEvent,
} from "@/lib/whatsapp/remote";
import { whatsappSenderAllowed } from "@/lib/whatsapp/guard";
import { whatsappSignatureOk } from "@/lib/whatsapp/signature";
import { takeTurn } from "@/lib/whatsapp/turn";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const verify = readWhatsappVerifyToken();
  if (verify.state === "missing") return NextResponse.json({ error: "config_missing" }, { status: 503 });
  const expected = verify.state === "set" ? verify.value : "";
  if (mode !== "subscribe" || !challenge || !(await sameSecret(token ?? "", expected))) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return new NextResponse(challenge, { status: 200 });
}

export async function POST(request: Request) {
  const limited = await readWebhookBody(request);
  if (!limited.ok) return NextResponse.json({ ok: false, error: "too_large" }, { status: 413 });
  const appSecret = readWhatsappAppSecret();
  if (appSecret.state === "missing") return NextResponse.json({ error: "config_missing" }, { status: 503 });
  const raw = limited.raw;
  const ok = await whatsappSignatureOk(raw, request.headers.get("x-hub-signature-256"), appSecret.state === "set" ? appSecret.value : undefined);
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
    if (!whatsappSenderAllowed(message.from)) continue;
    const memoryOk = allowAction(`whatsapp:${message.from}`, 20, 10 * 60 * 1000);
    const remoteOk = memoryOk && (await whatsappRateOk(message.from));
    if (!memoryOk || !remoteOk) {
      await notifyWhatsappRateLimit(message.from);
      continue;
    }
    try {
      if ((await acceptWhatsappInbox(message.id, { from: message.from })) === "replay") {
        replay = true;
        continue;
      }
      await runTurn(message);
    } catch {
      await releaseWhatsappInbox(message.id).catch(() => undefined);
      return NextResponse.json({ ok: false }, { status: 500 });
    }
  }
  const delivery = deliverOutboxSafely();
  if (!scheduleOutboxDelivery(delivery)) {
    const deliveryError = await delivery;
    if (isConfigMissing(deliveryError)) return NextResponse.json({ error: "config_missing" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, replay });
}

async function deliverOutboxSafely(): Promise<unknown> {
  try {
    await deliverWhatsappOutbox();
    return null;
  } catch (error) {
    if (isConfigMissing(error)) return error;
    // A send failure leaves the row pending for the next minute. The turn itself is already saved.
    return null;
  }
}

function scheduleOutboxDelivery(work: Promise<unknown>): boolean {
  const guarded = work.then((error) => {
    if (isConfigMissing(error)) {
      console.warn(JSON.stringify({ event: "whatsapp_outbox_config_missing" }));
    }
  });
  try {
    const cf = getCloudflareContext();
    cf.ctx.waitUntil(guarded);
    return true;
  } catch {
    // Worker context is missing in unit tests and some local runs.
  }
  try {
    after(() => guarded);
    return true;
  } catch {
    return false;
  }
}

async function runTurn(message: { id: string; from: string; text: string }) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const claimed = await claimWhatsappSession(message.from, message.id);
    if (!claimed.ok) {
      if (claimed.error === "busy") {
        await wait(30 * (attempt + 1));
        continue;
      }
      throw new Error("whatsapp_session_claim_failed");
    }
    const deps = depsFor(message.from, message.id);
    await deps.events();
    const next = await takeTurn(claimed.session, { phone: message.from, text: message.text }, deps);
    const saved = await saveWhatsappSession(next.session, claimed.version, message.id);
    if (!saved.ok) {
      await wait(30 * (attempt + 1));
      continue;
    }
    await enqueueWhatsappReplies(message.id, message.from, next.messages);
    return;
  }
  throw new Error("whatsapp_session_busy");
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function attemptKey(messageId: string, kind: "hold" | "free") {
  const key = `wa-${kind}-${messageId}`;
  return key.length >= 16 ? key : `${key}-pad-key`;
}

async function catalogueEvents(): Promise<CatalogueEvent[]> {
  try {
    const remote = await loadWhatsappCatalogue();
    if (Array.isArray(remote)) return remote;
    if (remote === null && isLocalPreview()) return memoryEvents();
    return [];
  } catch {
    return isLocalPreview() ? memoryEvents() : [];
  }
}

function chargeEmailOrAbort(): string | null {
  const configured = readWhatsappChargeEmail();
  if (configured) return configured;
  if (isLocalPreview()) return "buyer@messages.myticket.test";
  console.warn(JSON.stringify({ event: "whatsapp_charge_email_missing" }));
  return null;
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

function depsFor(phone: string, messageId: string) {
  const e164 = phone.startsWith("+") ? phone : `+${phone.replace(/\D/g, "")}`;
  let known: CatalogueEvent[] = [];
  const remember = (events: CatalogueEvent[]) => {
    known = events;
  };
  const tierOf = (tierId: string) => known.flatMap((event) => event.tiers).find((tier) => tier.id === tierId);
  const eventOf = (tierId: string) => known.find((event) => event.tiers.some((tier) => tier.id === tierId));
  return {
    async events() {
      const list = (await catalogueEvents()).filter((event) => event.whatsappSales && event.status === "published");
      remember(list);
      return list;
    },
    async eventByCode(code: string) {
      const list = await catalogueEvents();
      remember(list);
      const needle = code.trim().toLowerCase();
      return (
        list.find(
          (event) =>
            event.slug === needle ||
            event.whatsappCode === needle ||
            event.title.toLowerCase().includes(needle),
        ) ?? null
      );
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
        idempotencyKey: attemptKey(messageId, "hold"),
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    pay(orderId: string, name: string, network?: string, momoPhone?: string) {
      const email = chargeEmailOrAbort();
      if (!email) return Promise.resolve({ ok: false as const });
      const picked = network === "telecel" ? "telecel" : network === "at" || network === "atmoney" ? "at" : "mtn";
      return startPayment({
        orderId,
        idempotencyKey: `wa-pay-${orderId}`,
        channel: "momo",
        network: picked,
        name,
        phone: momoPhone || e164,
        email,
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
        idempotencyKey: attemptKey(messageId, "free"),
        turnstileToken: null,
        remoteIp: null,
        humanCheck: "whatsapp",
      });
    },
    coupon(orderId: string, code: string) {
      return redeemCoupon(orderId, code);
    },
    payLink(orderId: string) {
      const email = chargeEmailOrAbort();
      if (!email) return Promise.resolve({ ok: false as const });
      return checkoutLinkForOrder(orderId, email);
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
