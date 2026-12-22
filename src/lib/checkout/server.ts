import { markFeaturedPaidFromVerify } from "@/lib/featured/paid";
import { rpcDynamic } from "@/lib/supabase/rpc-dynamic";
import { createServiceClient } from "@/lib/supabase/server";
import { quoteOrder } from "@/lib/fees/quote";
import { verifyTransaction, chargeTestMobileMoney, initializeTestTransaction, networkToProvider, assertPaystackTestSecret, allowedPaystackUrl } from "@/lib/payments/paystack";
import { settleRefund } from "@/lib/payments/refund-retry";
import { quotePack } from "@/lib/checkout/packs";
import { readPaystackSecret, requirePaystackSecret } from "@/lib/env/myticket";
import { appEnvironment } from "@/lib/runtime-env";
import { turnstileOk } from "@/lib/turnstile/verify";

import { checkoutMessage } from "./copy";
import { guestPhone, validEmail, validTicketName } from "./guest";
import { paidWordAllowed } from "@/lib/whatsapp/guard";
import { issueTickets } from "@/lib/tickets/issue";
import { queueWhatsappTicket } from "@/lib/whatsapp/outbox";

import { isLocalPreview, memoryStore } from "./memory";

type Json = Record<string, unknown>;

function row(data: unknown): Json {
  return data && typeof data === "object" ? (data as Json) : {};
}

function message(code: unknown): string {
  return checkoutMessage(typeof code === "string" ? code : undefined);
}

async function rpc(name: string, args: Json): Promise<Json> {
  const supabase = createServiceClient();
  if (!supabase) throw new Error("unconfigured");
  const { data, error } = await rpcDynamic(supabase, name, args as Record<string, unknown>);
  if (error) throw new Error(error.message);
  return row(data);
}

export async function placeHold(input: {
  eventId: string;
  tierId: string;
  quantity: number;
  idempotencyKey: string;
  turnstileToken: string | null;
  remoteIp: string | null;
  /** Set only by the verified WhatsApp handler. The public checkout route never sets this. */
  humanCheck?: "turnstile" | "whatsapp";
}) {
  if (input.humanCheck !== "whatsapp") {
    const human = await turnstileOk({
      token: input.turnstileToken,
      secret: process.env.TURNSTILE_SECRET_KEY,
      environment: appEnvironment(),
      remoteIp: input.remoteIp,
    });
    if (!human) return { ok: false as const, error: "turnstile", message: message("turnstile") };
  }
  if (isLocalPreview()) {
    const result = await memoryStore().createHold(input.eventId, input.tierId, input.quantity, input.idempotencyKey);
    return result;
  }
  const data = await rpc("create_hold", {
    p_event_id: input.eventId,
    p_tier_id: input.tierId,
    p_quantity: input.quantity,
    p_idempotency_key: input.idempotencyKey,
  });
  if (data.ok !== true) return { ok: false, error: data.error, message: message(data.error) };
  return {
    ok: true,
    replay: data.replay === true,
    holdId: data.hold_id,
    orderId: data.order_id,
    expiresAt: data.expires_at,
    buyerTotalPesewas: data.buyer_total_pesewas,
    quote: data.quote,
  };
}

export async function redeemCoupon(orderId: string, code: string) {
  const result = isLocalPreview()
    ? await Promise.resolve(memoryStore().applyCoupon(orderId, code))
    : await (async () => {
        const data = await rpc("apply_coupon", { p_order_id: orderId, p_code: code });
        if (data.ok !== true) return { ok: false as const, error: data.error, message: message(data.error) };
        return { ok: true as const, quote: data.quote, code: String(data.code ?? code) };
      })();
  if (!result.ok) return result;
  const quote = row(result.quote);
  return {
    ok: true as const,
    code: result.code,
    buyerTotalPesewas: Number(quote.buyerTotalPesewas ?? quote.buyer_total_pesewas),
  };
}

export async function extendCheckoutHold(holdId: string) {
  if (isLocalPreview()) return memoryStore().extendHold(holdId);
  const data = await rpc("extend_hold", { p_hold_id: holdId });
  return { ok: data.ok === true, error: data.error, expiresAt: data.expires_at };
}

export async function startPayment(input: {
  orderId: string;
  idempotencyKey: string;
  channel: "momo" | "card";
  network: string | null;
  name: string;
  phone: string;
  email: string;
  turnstileToken: string | null;
  remoteIp: string | null;
  callbackOrigin?: string;
  clientAmountPesewas?: number;
  humanCheck?: "turnstile" | "whatsapp";
}) {
  if (!validTicketName(input.name)) return { ok: false as const, error: "bad_name", message: message("bad_name") };
  const phone = guestPhone(input.phone);
  if (!phone) return { ok: false as const, error: "bad_phone", message: message("bad_phone") };
  if (!validEmail(input.email)) return { ok: false as const, error: "bad_email", message: message("bad_email") };
  if (input.humanCheck !== "whatsapp") {
    const human = await turnstileOk({
      token: input.turnstileToken,
      secret: process.env.TURNSTILE_SECRET_KEY,
      environment: appEnvironment(),
      remoteIp: input.remoteIp,
    });
    if (!human) return { ok: false as const, error: "turnstile", message: message("turnstile") };
  }

  const created = isLocalPreview()
    ? memoryStore().createPayment({ ...input, phone })
    : await (async () => {
        const data = await rpc("create_payment_attempt", {
          p_order_id: input.orderId,
          p_idempotency_key: input.idempotencyKey,
          p_channel: input.channel,
          p_network: input.network,
          p_buyer_name: input.name,
          p_buyer_phone: phone,
          p_buyer_email: input.email,
        });
        if (data.ok !== true) return { ok: false as const, error: String(data.error ?? "not_found") };
        return {
          ok: true as const,
          replay: data.replay === true,
          reference: String(data.reference),
          amountPesewas: Number(data.amount_pesewas),
        };
      })();

  if (!created.ok) return { ...created, message: message(created.error) };

  const paystack = readPaystackSecret();
  if (paystack.state === "missing") {
    return { ok: false as const, error: "config_missing", message: message("config_missing") };
  }
  if (paystack.state === "local_stub") {
    return { ...created, mode: "local-stub" as const, phone };
  }
  const secret = paystack.value;
  if (input.channel === "card") {
    try {
      assertPaystackTestSecret(secret);
      const callbackUrl = input.callbackOrigin ? `${input.callbackOrigin}/c/${created.reference}` : undefined;
      const charged = await initializeTestTransaction(
        {
          email: input.email.trim(),
          amountPesewas: created.amountPesewas,
          reference: created.reference,
          callbackUrl,
        },
        secret,
      );
      if (!charged.ok) return { ok: false as const, error: "paystack_missing", message: message("paystack_missing") };
      return { ...created, mode: "card" as const, phone, authorizationUrl: charged.authorizationUrl };
    } catch {
      return { ok: false as const, error: "paystack_missing", message: message("paystack_missing") };
    }
  }
  const provider = networkToProvider(input.network ?? "");
  if (!provider) return { ok: false as const, error: "bad_phone", message: message("bad_phone") };
  try {
    assertPaystackTestSecret(secret);
    const charged = await chargeTestMobileMoney(
      {
        email: input.email.trim(),
        amountPesewas: created.amountPesewas,
        reference: created.reference,
        phone,
        provider,
      },
      secret ?? "",
    );
    if (!charged.ok) return { ok: false as const, error: "paystack_missing", message: message("paystack_missing") };
  } catch {
    return { ok: false as const, error: "paystack_missing", message: message("paystack_missing") };
  }
  return { ...created, mode: "paystack" as const, phone };
}

/** Hosted Paystack test checkout for an order that already has one pending payment. A second call returns the stored link and does not initialize again. */
export async function checkoutLinkForOrder(orderId: string, email: string) {
  if (!isLocalPreview()) {
    const supabase = createServiceClient();
    if (!supabase) return { ok: false as const };
    const { data } = await supabase
      .from("payments")
      .select("reference, amount_pesewas, authorization_url")
      .eq("order_id", orderId)
      .eq("status", "pending")
      .limit(1)
      .maybeSingle();
    if (!data?.reference) return { ok: false as const };
    if (typeof data.authorization_url === "string" && allowedPaystackUrl(data.authorization_url)) {
      return { ok: true as const, authorizationUrl: data.authorization_url };
    }
    const paystack = readPaystackSecret();
    if (paystack.state === "missing") return { ok: false as const, error: "config_missing" };
    if (paystack.state !== "set") return { ok: false as const };
    const secret = paystack.value;
    const charged = await initializeTestTransaction(
      { email, amountPesewas: Number(data.amount_pesewas), reference: String(data.reference) },
      secret,
    );
    if (!charged.ok) return { ok: false as const };
    await supabase.rpc("save_payment_authorization", { p_reference: data.reference, p_url: charged.authorizationUrl });
    return { ok: true as const, authorizationUrl: charged.authorizationUrl };
  }

  const payment = memoryStore().payments.find((item) => item.orderId === orderId && item.status === "pending");
  if (!payment) return { ok: false as const };
  if (payment.authorizationUrl && allowedPaystackUrl(payment.authorizationUrl)) {
    return { ok: true as const, authorizationUrl: payment.authorizationUrl };
  }
  const paystack = readPaystackSecret();
  if (paystack.state === "missing") return { ok: false as const, error: "config_missing" };
  if (paystack.state !== "set") return { ok: false as const };
  const secret = paystack.value;
  const charged = await initializeTestTransaction(
    { email, amountPesewas: payment.amountPesewas, reference: payment.reference },
    secret,
  );
  if (!charged.ok) return { ok: false as const };
  const stored = memoryStore().rememberCheckoutLink(payment.reference, charged.authorizationUrl);
  if (!stored) return { ok: false as const };
  return { ok: true as const, authorizationUrl: stored };
}

export async function simulateLocalPayment(reference: string) {
  if (!paidWordAllowed()) return { ok: false as const, error: "not_found" };
  if (!isLocalPreview()) return { ok: false as const, error: "not_found" };
  const current = memoryStore().status(reference);
  if (!current?.payment) return { ok: false as const, error: "not_found" };
  const marked = memoryStore().markPaid(reference, current.payment.amountPesewas, "GHS");
  if (await issueIfPaid(reference, marked)) await queueWhatsappTicket(reference);
  return marked;
}

export async function claimFree(input: {
  eventId: string;
  tierId: string;
  quantity: number;
  name: string;
  phone: string;
  phoneAgain: string;
  idempotencyKey: string;
  turnstileToken: string | null;
  remoteIp: string | null;
  humanCheck?: "turnstile" | "whatsapp";
}) {
  if (!validTicketName(input.name)) return { ok: false as const, error: "bad_name", message: message("bad_name") };
  const phone = guestPhone(input.phone);
  const again = guestPhone(input.phoneAgain);
  if (!phone || phone !== again) return { ok: false as const, error: "bad_phone", message: message("bad_phone") };
  if (input.humanCheck !== "whatsapp") {
    const human = await turnstileOk({
      token: input.turnstileToken,
      secret: process.env.TURNSTILE_SECRET_KEY,
      environment: appEnvironment(),
      remoteIp: input.remoteIp,
    });
    if (!human) return { ok: false as const, error: "turnstile", message: message("turnstile") };
  }

  if (isLocalPreview()) {
    const result = await memoryStore().freeClaim({
      eventId: input.eventId,
      tierId: input.tierId,
      quantity: input.quantity,
      name: input.name,
      phone,
      key: input.idempotencyKey,
    });
    if (!result.ok) return result;
    const reference = `free_${result.orderId}`;
    await issueTickets(reference);
    return { ok: true as const, reference };
  }
  const data = await rpc("free_claim", {
    p_event_id: input.eventId,
    p_tier_id: input.tierId,
    p_quantity: input.quantity,
    p_buyer_name: input.name,
    p_buyer_phone: phone,
    p_idempotency_key: input.idempotencyKey,
  });
  if (data.ok !== true) return { ok: false as const, error: data.error, message: message(data.error) };
  const reference = `free_${data.order_id}`;
  await issueTickets(reference);
  return { ok: true as const, reference };
}

export async function paymentStatus(reference: string, alreadyVerified = false): Promise<Record<string, unknown> | null> {
  if (isLocalPreview()) {
    const current = memoryStore().status(reference);
    if (!alreadyVerified && current?.payment?.status === "pending" && readPaystackSecret().state === "set") {
      await verifyAndMark(reference);
      return paymentStatus(reference, true);
    }
    if (!current?.order || !current.event) return null;
    return {
      reference,
      paymentStatus: current.payment?.status ?? "verified",
      result: current.payment?.result ?? current.order.outcome ?? "free",
      outcome: current.order.outcome ?? null,
      orderStatus: current.order.status,
      title: current.event.title,
      buyerName: current.order.name ?? "",
      buyerTotalPesewas: current.order.buyerTotalPesewas,
      slug: current.event.slug,
    };
  }
  const supabase = createServiceClient();
  if (!supabase) return null;
  if (reference.startsWith("free_")) {
    const id = reference.slice(5);
    const { data } = await supabase
      .from("orders")
      .select("id, status, outcome, buyer_name, buyer_total_pesewas, event_id, events(title, slug)")
      .eq("id", id)
      .maybeSingle();
    if (!data) return null;
    const event = data.events as { title?: string; slug?: string } | null;
    return {
      reference,
      paymentStatus: "verified",
      result: data.outcome ?? "free",
      outcome: data.outcome,
      orderStatus: data.status,
      title: event?.title ?? "Event",
      buyerName: data.buyer_name ?? "",
      buyerTotalPesewas: data.buyer_total_pesewas,
      slug: event?.slug ?? "",
    };
  }
  const { data } = await supabase
    .from("payments")
    .select("reference, status, amount_pesewas, orders(status, outcome, buyer_name, buyer_total_pesewas, events(title, slug))")
    .eq("reference", reference)
    .maybeSingle();
  if (!data) return null;
  if (!alreadyVerified && data.status === "pending" && readPaystackSecret().state === "set") {
    await verifyAndMark(reference);
    return paymentStatus(reference, true);
  }
  const order = data.orders as {
    status?: string;
    outcome?: string;
    buyer_name?: string;
    buyer_total_pesewas?: number;
    events?: { title?: string; slug?: string };
  } | null;
  return {
    reference,
    paymentStatus: data.status,
    result: order?.outcome ?? data.status,
    outcome: order?.outcome ?? null,
    orderStatus: order?.status ?? "pending_payment",
    title: order?.events?.title ?? "Event",
    buyerName: order?.buyer_name ?? "",
    buyerTotalPesewas: order?.buyer_total_pesewas ?? data.amount_pesewas,
    slug: order?.events?.slug ?? "",
  };
}

type Marked = { ok: boolean; result: string; refund_pesewas?: number; ticketsIssued?: boolean };

export async function markPaidFromVerify(reference: string, amount: number, currency: string): Promise<Marked> {
  if (reference.startsWith("ft_")) {
    const marked = await markFeaturedPaidFromVerify(reference, amount, currency);
    return { ok: marked.ok, result: marked.result };
  }
  if (isLocalPreview()) {
    const pack = memoryStore().markPackPaid(reference, amount, currency);
    if (pack) return pack;
    const marked = memoryStore().markPaid(reference, amount, currency) as Marked;
    marked.ticketsIssued = await issueIfPaid(reference, marked);
    return marked;
  }
  if (reference.startsWith("pk_")) {
    return row(await rpc("mark_pack_paid", { p_reference: reference, p_amount: amount, p_currency: currency })) as Marked;
  }
  const marked = row(await rpc("mark_order_paid", { p_reference: reference, p_amount: amount, p_currency: currency })) as Marked;
  marked.ticketsIssued = await issueIfPaid(reference, marked);
  return marked;
}

async function issueIfPaid(reference: string, marked: Marked): Promise<boolean> {
  if (!marked.ok) return false;
  if (marked.result !== "paid" && marked.result !== "issued" && marked.result !== "late_paid" && marked.result !== "duplicate_noop") {
    return false;
  }
  try {
    await issueTickets(reference);
    return true;
  } catch (err) {
    const name = err instanceof Error ? err.name : "Error";
    const detail =
      err instanceof Error && /^ticket_[a-z0-9_]+$/.test(err.message) ? err.message : name;
    console.error("ticket issue failed", detail);
    return false;
  }
}

export async function startPackPurchase(input: {
  eventId: string;
  size: number;
  idempotencyKey: string;
  email?: string;
  callbackUrl?: string;
  clientAmountPesewas?: number;
}) {
  const quote = quotePack(input.size);
  if (!quote) return { ok: false as const, error: "needs_fix" };
  if (input.idempotencyKey.trim().length < 16) return { ok: false as const, error: "bad_key" };

  if (isLocalPreview()) {
    const started = memoryStore().startPack(input.eventId, input.size, input.idempotencyKey, quote);
    if (!started.ok) return started;
    const paystack = readPaystackSecret();
    if (paystack.state === "missing") return { ok: false as const, error: "config_missing" };
    if (paystack.state === "local_stub") {
      return {
        ...started,
        mode: "local-stub" as const,
        label: "Test payment on this computer. No money moves.",
      };
    }
    const secret = paystack.value;
    if (!started.replay) {
      try {
        assertPaystackTestSecret(secret);
        const charged = await initializeTestTransaction(
          {
            email: input.email?.trim() || "pack-test@example.test",
            amountPesewas: started.amountPesewas,
            reference: started.reference,
            callbackUrl: input.callbackUrl,
          },
          secret,
        );
        if (!charged.ok) return { ok: false as const, error: "paystack_missing" };
        memoryStore().savePackAuthorization(started.reference, charged.authorizationUrl);
        return { ...started, mode: "paystack" as const, authorizationUrl: charged.authorizationUrl };
      } catch {
        return { ok: false as const, error: "paystack_missing" };
      }
    }
    const stored = started.authorizationUrl;
    if (stored && allowedPaystackUrl(stored)) {
      return { ...started, mode: "paystack" as const, authorizationUrl: stored };
    }
    return { ...started, mode: "paystack" as const };
  }

  let data;
  try {
    data = await rpc("start_pack_payment", {
      p_event_id: input.eventId,
      p_pack_size: input.size,
      p_idempotency_key: input.idempotencyKey,
    });
  } catch {
    return { ok: false as const, error: "needs_fix" };
  }
  if (data.ok !== true) return { ok: false as const, error: String(data.error ?? "needs_fix") };
  const amountPesewas = Number(data.amount_pesewas);
  const reference = String(data.reference);
  const paystack = readPaystackSecret();
  if (paystack.state !== "set") return { ok: false as const, error: "config_missing" };
  const secret = paystack.value;
  if (data.replay !== true) {
    try {
      assertPaystackTestSecret(secret);
      const charged = await initializeTestTransaction(
        { email: input.email?.trim() || "pack-test@example.test", amountPesewas, reference, callbackUrl: input.callbackUrl },
        secret,
      );
      if (!charged.ok) return { ok: false as const, error: "paystack_missing" };
      try {
        await rpc("save_pack_authorization", { p_reference: reference, p_url: charged.authorizationUrl });
      } catch {
        // The first request still gets the link. A resubmit reads it back only after this save.
      }
      return { ok: true as const, replay: false, reference, amountPesewas, mode: "paystack" as const, authorizationUrl: charged.authorizationUrl };
    } catch {
      return { ok: false as const, error: "paystack_missing" };
    }
  }
  const stored = typeof data.authorization_url === "string" ? data.authorization_url : "";
  if (stored && allowedPaystackUrl(stored)) {
    return { ok: true as const, replay: true, reference, amountPesewas, mode: "paystack" as const, authorizationUrl: stored };
  }
  return { ok: true as const, replay: true, reference, amountPesewas, mode: "paystack" as const };
}

/** Completes a pack only in local preview, through the same mark function a verified payment uses. */
export function recordLocalPackTest(reference: string) {
  if (appEnvironment() !== "local" || readPaystackSecret().state === "set") return { ok: false as const, error: "not_found" };
  const payment = memoryStore().packPayments.find((item) => item.reference === reference);
  if (!payment) return { ok: false as const, error: "not_found" };
  return memoryStore().markPackPaid(reference, payment.buyerTotalPesewas, "GHS");
}

async function refundRecordedCharge(reference: string, marked: Marked) {
  const secret = requirePaystackSecret();
  if (!secret) return;
  const refundable =
    marked.result === "late_refund" ||
    marked.result === "duplicate_refund" ||
    marked.result === "coupon_exhausted" ||
    (marked.result === "amount_mismatch" && typeof marked.refund_pesewas === "number");
  if (!refundable) return;
  await settleRefund({
    reference,
    amountPesewas: marked.refund_pesewas,
    reason: marked.result,
  });
}

export async function verifyAndMark(reference: string) {
  const secret = requirePaystackSecret();
  if (!secret) return null;
  let verified;
  try {
    verified = await verifyTransaction(reference, secret);
  } catch {
    return null;
  }
  if (!verified.ok) return verified;
  const marked = await markPaidFromVerify(verified.reference, verified.amountPesewas, verified.currency);
  await refundRecordedCharge(verified.reference, marked);
  if (marked.ticketsIssued) await queueWhatsappTicket(verified.reference);
  return { verified, marked };
}

export function allInPesewas(pricePesewas: number, admitsCount: number): number {
  return quoteOrder([{ unitPricePesewas: pricePesewas, quantity: 1, admitsCount }]).buyerTotalPesewas;
}
