import { checkoutMessage, PAY_COPY } from "@/lib/checkout/copy";
import { formatCountdown } from "@/lib/ui/countdown";

export const PROMPT_MS = 180_000;
export const CARD_CHECK_MS = 30_000;

export type PayNetwork = "mtn" | "telecel" | "at";

export type PayScreen =
  | "s04"
  | "s04c"
  | "s04d"
  | "tw1"
  | "tw1-nomore"
  | "tw2"
  | "s04x"
  | "s04h"
  | "s04-debt"
  | "nw2"
  | "n07"
  | "free"
  | "s05"
  | "s05c"
  | "s05g"
  | "s05b"
  | "s05-timeout"
  | "s05-offline"
  | "s05-otp"
  | "s05-other"
  | "n10"
  | "m4z"
  | "wo1"
  | "wo2"
  | "stub";

export const CHECKOUT_PREVIEW_IDS = [
  "s04",
  "s04c",
  "s04d",
  "tw1",
  "tw1-nomore",
  "tw2",
  "s04x",
  "s04h",
  "s04-debt",
  "nw2",
  "n07",
  "s05",
  "s05c",
  "s05g",
  "s05b",
  "s05-timeout",
  "s05-offline",
  "s05-otp",
  "s05-other",
  "n10",
  "m4z",
  "wo1",
  "wo2",
] as const;

export type CheckoutPreviewId = (typeof CHECKOUT_PREVIEW_IDS)[number];

const PREVIEW_LABELS: Record<CheckoutPreviewId, string> = {
  s04: "Guest details and payment",
  s04c: "Coupon applied",
  s04d: "Coupon not accepted",
  tw1: "Hold under 2 minutes",
  "tw1-nomore": "No more hold time",
  tw2: "Hold ended",
  s04x: "Organiser at the sales limit",
  s04h: "Sales on hold",
  "s04-debt": "Tickets not on sale",
  nw2: "Network error",
  n07: "Bot check failed",
  s05: "Waiting for Mobile Money",
  s05c: "Still checking",
  s05g: "Payment prompt already open",
  s05b: "Payment not approved",
  "s05-timeout": "Prompt timed out",
  "s05-offline": "Approve on your phone",
  "s05-otp": "Approval code",
  "s05-other": "Pay another way",
  n10: "Card payment did not go through",
  m4z: "Coupon covers the ticket",
  wo1: "Waitlist offer",
  wo2: "Waitlist offer ended",
};

export function checkoutPreviewLabel(id: CheckoutPreviewId): string {
  return PREVIEW_LABELS[id];
}

export function isCheckoutPreview(state: string): state is CheckoutPreviewId {
  return (CHECKOUT_PREVIEW_IDS as readonly string[]).includes(state);
}

export function formatPrompt(remainingMs: number): string {
  return formatCountdown(remainingMs);
}

export function promptRemaining(startedAt: number, now: number): number {
  if (!Number.isFinite(startedAt) || !Number.isFinite(now)) return 0;
  return Math.max(0, PROMPT_MS - (now - startedAt));
}

/** Spoken only at 60s and 30s. Every other second stays quiet. */
export function promptAnnouncement(remainingMs: number): string | null {
  const seconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  if (seconds !== 60 && seconds !== 30) return null;
  return `${seconds} seconds left to approve this payment.`;
}

export function promptPhase(remainingMs: number, pending: boolean): "running" | "still" | "settled" {
  if (!pending) return "settled";
  if (remainingMs <= 0) return "still";
  return "running";
}

export function cardReturnPhase(elapsedMs: number, pending: boolean): "checking" | "still" | "settled" {
  if (!pending) return "settled";
  if (elapsedMs >= CARD_CHECK_MS) return "still";
  return "checking";
}

export function promptNetwork(network: PayNetwork): { short: string; name: string; others: string; dial: boolean } {
  switch (network) {
    case "mtn":
      return { short: "MTN", name: "MTN", others: "Telecel Cash and AT Money", dial: true };
    case "telecel":
      return { short: "Telecel", name: "Telecel Cash", others: "MTN and AT Money", dial: false };
    case "at":
      return { short: "AT Money", name: "AT Money", others: "MTN and Telecel Cash", dial: false };
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}

export type PriceLine = { label: string; pesewas: number };

type QuoteLike = {
  ticketPesewas?: number;
  ticket_pesewas?: number;
  bookingFeePesewas?: number;
  booking_fee_pesewas?: number;
  paymentFeePesewas?: number;
  payment_fee_pesewas?: number;
};

function quoteNumber(quote: QuoteLike, camel: keyof QuoteLike, snake: keyof QuoteLike): number | null {
  const value = quote[camel] ?? quote[snake];
  return typeof value === "number" ? value : null;
}

type TotalSource = {
  buyerTotalPesewas?: unknown;
  buyer_total_pesewas?: unknown;
  quote?: TotalSource | null;
};

function finitePesewas(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Order total from a server payload. CamelCase and snake_case are the same field. */
export function orderTotalPesewas(source: TotalSource | null | undefined): number | null {
  if (!source) return null;
  const own = finitePesewas(source.buyerTotalPesewas) ?? finitePesewas(source.buyer_total_pesewas);
  if (own != null) return own;
  if (source.quote && source.quote !== source) return orderTotalPesewas(source.quote);
  return null;
}

/** Line items from a hold quote. A coupon hides these until a fresh quote exists. */
export function priceLines(quote: QuoteLike | undefined, couponApplied: boolean): PriceLine[] | null {
  if (couponApplied || !quote) return null;
  const ticket = quoteNumber(quote, "ticketPesewas", "ticket_pesewas");
  const booking = quoteNumber(quote, "bookingFeePesewas", "booking_fee_pesewas");
  const payment = quoteNumber(quote, "paymentFeePesewas", "payment_fee_pesewas");
  if (ticket == null || booking == null || payment == null) return null;
  return [
    { label: "Tickets", pesewas: ticket },
    { label: "Booking fee", pesewas: booking },
    { label: "Payment fee", pesewas: payment },
  ];
}

export function paystackCheckoutUrl(url: string | undefined): string | null {
  if (!url || !url.startsWith("https://checkout.paystack.com/")) return null;
  return url;
}

export type PayProblem =
  | { kind: "field"; field: "name" | "phone" | "email"; message: string }
  | { kind: "turnstile" }
  | { kind: "blocked"; code: "sales_cap" | "sales_held" | "organizer_debt"; message: string }
  | { kind: "free" }
  | { kind: "ended" }
  | { kind: "banner"; message: string }
  | { kind: "alert"; message: string };

export function classifyPayProblem(input: { status: number; error?: string }): PayProblem {
  if (input.status === 0) return { kind: "banner", message: PAY_COPY.networkDown };
  if (input.status === 429) return { kind: "banner", message: checkoutMessage("rate_limit") };
  if (input.status === 503) return { kind: "banner", message: checkoutMessage(undefined) };
  const error = input.error ?? "";
  switch (error) {
    case "bad_name":
      return { kind: "field", field: "name", message: checkoutMessage(error) };
    case "bad_phone":
      return { kind: "field", field: "phone", message: checkoutMessage(error) };
    case "bad_email":
      return { kind: "field", field: "email", message: checkoutMessage(error) };
    case "turnstile":
      return { kind: "turnstile" };
    case "sales_cap":
    case "sales_held":
    case "organizer_debt":
      return { kind: "blocked", code: error, message: checkoutMessage(error) };
    case "use_free_claim":
      return { kind: "free" };
    case "hold_expired":
      return { kind: "ended" };
    case "paystack_missing":
    case "config_missing":
    case "rate_limit":
      return { kind: "banner", message: checkoutMessage(error) };
    case "bad_channel":
    case "phone_limit":
    case "not_found":
    case "idempotency_conflict":
    case "amount_mismatch":
      return { kind: "alert", message: checkoutMessage(error) };
    default:
      return { kind: "alert", message: checkoutMessage(error || undefined) };
  }
}

export function blockedScreen(code: "sales_cap" | "sales_held" | "organizer_debt"): PayScreen {
  switch (code) {
    case "sales_cap":
      return "s04x";
    case "sales_held":
      return "s04h";
    case "organizer_debt":
      return "s04-debt";
    default: {
      const unreachable: never = code;
      return unreachable;
    }
  }
}

/** Automatic status reads run only while the sheet is open and the prompt and hold are still live. */
export function statusPollRuns(input: {
  open: boolean;
  waiting: boolean;
  localStub: boolean;
  promptEnded: boolean;
  holdEnded: boolean;
}): boolean {
  return input.open && input.waiting && !input.localStub && !input.promptEnded && !input.holdEnded;
}

export function livePayScreen(input: {
  waiting: boolean;
  localStub: boolean;
  replayNotice: boolean;
  promptEnded: boolean;
  pending: boolean;
  blocked: "sales_cap" | "sales_held" | "organizer_debt" | null;
  holdEnded: boolean;
  turnstile: boolean;
  freeClaim: boolean;
}): PayScreen {
  if (input.waiting && input.localStub) return "stub";
  if (input.waiting && input.replayNotice) return "s05g";
  if (input.waiting && input.promptEnded && input.pending) return "s05c";
  if (input.waiting) return "s05";
  if (input.blocked) return blockedScreen(input.blocked);
  if (input.holdEnded) return "tw2";
  if (input.turnstile) return "n07";
  if (input.freeClaim) return "free";
  return "s04";
}

/** Codes the pay, coupon, and extend routes can return to the buyer. */
export const BUYER_API_CODES = [
  "bad_name",
  "bad_phone",
  "bad_email",
  "turnstile",
  "not_found",
  "hold_expired",
  "phone_limit",
  "bad_channel",
  "use_free_claim",
  "paystack_missing",
  "config_missing",
  "rate_limit",
  "wrong",
  "expired",
  "used_up",
  "not_active",
  "sales_cap",
  "sales_held",
  "organizer_debt",
  "not_yet",
  "already_extended",
] as const;
