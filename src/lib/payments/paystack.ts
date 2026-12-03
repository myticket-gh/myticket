import { createHmac, timingSafeEqual } from "node:crypto";

const LIVE_PREFIX = "sk_" + "live_";

export class PaystackModeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaystackModeError";
  }
}

/** Test keys only. A live secret is refused and never sent. */
export function assertPaystackTestSecret(secret: string | undefined): string {
  if (!secret || secret.startsWith(LIVE_PREFIX) || !secret.startsWith("sk_test_")) {
    throw new PaystackModeError("Paystack test secret is required");
  }
  return secret;
}

export function paystackSignature(rawBody: string, secret: string): string {
  return createHmac("sha512", secret).update(rawBody).digest("hex");
}

export function signaturesMatch(expectedHex: string, received: string | null): boolean {
  if (!received) return false;
  const a = Buffer.from(expectedHex.toLowerCase());
  const b = Buffer.from(received.trim().toLowerCase());
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type VerifiedCharge = {
  ok: true;
  reference: string;
  amountPesewas: number;
  currency: string;
  status: string;
};

export type VerifyFailure = { ok: false; reason: string };

export async function verifyTransaction(
  reference: string,
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VerifiedCharge | VerifyFailure> {
  const key = assertPaystackTestSecret(secret);
  const response = await fetchImpl(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) },
  );
  if (!response.ok) return { ok: false, reason: "verify_failed" };
  const body = (await response.json()) as {
    data?: { status?: string; amount?: number; currency?: string; reference?: string };
  };
  const data = body.data;
  const amount = data?.amount;
  if (!data || data.status !== "success" || data.reference !== reference || data.currency !== "GHS") {
    return { ok: false, reason: "not_success" };
  }
  if (typeof amount !== "number" || !Number.isInteger(amount)) return { ok: false, reason: "bad_amount" };
  return { ok: true, reference, amountPesewas: amount, currency: data.currency, status: data.status };
}

export async function createTestRecipient(
  input: { name: string; accountNumber: string; bankCode: string; type: "mobile_money" | "nuban" },
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ recipientCode: string } | { error: string }> {
  const key = assertPaystackTestSecret(secret);
  const response = await fetchImpl("https://api.paystack.co/transferrecipient", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      type: input.type,
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: "GHS",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return { error: "recipient_failed" };
  const body = (await response.json()) as { data?: { recipient_code?: string } };
  if (!body.data?.recipient_code) return { error: "recipient_failed" };
  return { recipientCode: body.data.recipient_code };
}

/** Starts a test Mobile Money charge. This is not a Transfer. */
export async function chargeTestMobileMoney(
  input: { email: string; amountPesewas: number; reference: string; phone: string; provider: "mtn" | "atl" | "vod" },
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false }> {
  const key = assertPaystackTestSecret(secret);
  const response = await fetchImpl("https://api.paystack.co/charge", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: input.email,
      amount: input.amountPesewas,
      currency: "GHS",
      reference: input.reference,
      mobile_money: { phone: input.phone.replace("+", ""), provider: input.provider },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok ? { ok: true } : { ok: false };
}

/** Paystack's hosted test checkout only. Anything else is not a place we send people. */
export function allowedPaystackUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "checkout.paystack.com";
  } catch {
    return false;
  }
}

/** Starts one test-mode checkout. The amount must already be the server's figure. */
export async function initializeTestTransaction(
  input: { email: string; amountPesewas: number; reference: string; callbackUrl?: string },
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; authorizationUrl: string } | { ok: false }> {
  const key = assertPaystackTestSecret(secret);
  const response = await fetchImpl("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: input.email,
      amount: input.amountPesewas,
      currency: "GHS",
      reference: input.reference,
      ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return { ok: false };
  const json = (await response.json()) as { data?: { authorization_url?: string } };
  const authorizationUrl = json.data?.authorization_url;
  if (!authorizationUrl || !allowedPaystackUrl(authorizationUrl)) return { ok: false };
  return { ok: true, authorizationUrl };
}

/** Refunds a test charge. Refuses a live secret and never starts a transfer. */
export async function refundTestCharge(
  input: { reference: string; amountPesewas?: number; refundReference?: string },
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; existing?: boolean }> {
  const key = assertPaystackTestSecret(secret);
  const response = await fetchImpl("https://api.paystack.co/refund", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      transaction: input.reference,
      ...(input.refundReference ? { reference: input.refundReference } : {}),
      ...(typeof input.amountPesewas === "number" ? { amount: input.amountPesewas } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return { ok: true };
  // 409 means this refund reference was already used. It is the same refund, not a new failure.
  if (response.status === 409) return { ok: false, existing: true };
  return { ok: false };
}

export function networkToProvider(network: string): "mtn" | "atl" | "vod" | null {
  if (network === "mtn") return "mtn";
  if (network === "telecel") return "vod";
  if (network === "at") return "atl";
  return null;
}
