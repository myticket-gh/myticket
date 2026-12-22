import { createHmac, timingSafeEqual } from "node:crypto";

import { appEnvironment } from "@/lib/runtime-env";

const LIVE_PREFIX = "sk_" + "live_";
const TEST_PREFIX = "sk_test_";

export class PaystackModeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaystackModeError";
  }
}

function livePaystackAllowed(): boolean {
  return appEnvironment() === "production" && process.env.MYTICKET_PAYSTACK_ALLOW_LIVE === "true";
}

/** Accepts a test secret everywhere. A live secret is allowed only in production with the opt-in flag. */
export function assertPaystackSecret(secret: string | undefined): string {
  if (!secret) {
    throw new PaystackModeError("Paystack test secret is required");
  }
  if (secret.startsWith(LIVE_PREFIX)) {
    if (!livePaystackAllowed()) {
      throw new PaystackModeError("Paystack test secret is required");
    }
    return secret;
  }
  if (!secret.startsWith(TEST_PREFIX)) {
    throw new PaystackModeError("Paystack test secret is required");
  }
  return secret;
}

/** @deprecated Use assertPaystackSecret. Alias kept so out-of-scope callers keep compiling. */
export const assertPaystackTestSecret = assertPaystackSecret;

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
  const key = assertPaystackSecret(secret);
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

/** Paystack's transfer verify. A charge verify is a different endpoint and is not used here. */
export async function verifyTransfer(
  reference: string,
  secret: string,
  fetchImpl: typeof fetch = fetch,
  expected?: { amountPesewas: number },
): Promise<{ ok: true; status: string; reference: string } | VerifyFailure> {
  const key = assertPaystackSecret(secret);
  const response = await fetchImpl(
    `https://api.paystack.co/transfer/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) },
  );
  if (!response.ok) return { ok: false, reason: "verify_failed" };
  const body = (await response.json()) as {
    data?: { status?: string; reference?: string; amount?: number; currency?: string };
  };
  const status = body.data?.status ?? "";
  const currency = body.data?.currency;
  const amount = body.data?.amount;
  if (!body.data?.reference || body.data.reference !== reference) return { ok: false, reason: "mismatch" };
  if (currency && currency !== "GHS") return { ok: false, reason: "mismatch" };
  if (expected) {
    if (currency !== "GHS" || amount !== expected.amountPesewas) return { ok: false, reason: "mismatch" };
  }
  // A matched transfer keeps Paystack's status. An unrecognised status is not an amount mismatch.
  return { ok: true, status, reference };
}

export async function createTestRecipient(
  input: { name: string; accountNumber: string; bankCode: string; type: "mobile_money" | "nuban" },
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ recipientCode: string } | { error: string }> {
  const key = assertPaystackSecret(secret);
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
  const key = assertPaystackSecret(secret);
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
  const key = assertPaystackSecret(secret);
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

export type RefundProviderOutcome = "in_flight" | "succeeded" | "provider_failed" | "unknown" | "transport_failed";

export type RefundChargeResult = {
  ok: boolean;
  existing?: boolean;
  outcome: RefundProviderOutcome;
  providerStatus: string | null;
  providerRefundId: string | null;
  lastError: string | null;
};

type PaystackRefundRow = { status?: string; id?: number | string; reference?: string };

function listedRefunds(json: unknown): PaystackRefundRow[] {
  if (!json || typeof json !== "object") return [];
  const data = (json as { data?: PaystackRefundRow | PaystackRefundRow[] }).data;
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  return rows.filter((row): row is PaystackRefundRow => Boolean(row) && typeof row === "object");
}

function readRefundPayload(json: unknown): PaystackRefundRow | null {
  return listedRefunds(json)[0] ?? null;
}

function refundMatches(row: PaystackRefundRow, reference?: string, providerRefundId?: string): boolean {
  if (providerRefundId && row.id != null && String(row.id) === providerRefundId) return true;
  return Boolean(reference) && row.reference === reference;
}

function mapProviderStatus(status: string | undefined): RefundProviderOutcome {
  if (status === "pending" || status === "processing") return "in_flight";
  if (status === "processed") return "succeeded";
  if (status === "failed" || status === "needs-attention") return "provider_failed";
  return "unknown";
}

function resultFrom(status: string | undefined, id: string | null, existing = false): RefundChargeResult {
  const outcome = mapProviderStatus(status);
  if (outcome === "unknown") {
    return {
      ok: false,
      existing,
      outcome,
      providerStatus: status ?? null,
      providerRefundId: id,
      lastError: "unknown_provider_status",
    };
  }
  return {
    ok: outcome === "in_flight" || outcome === "succeeded",
    existing,
    outcome,
    providerStatus: status ?? null,
    providerRefundId: id,
    lastError: outcome === "provider_failed" ? "provider_refund_failed" : null,
  };
}

async function lookupPaystackRefund(
  reference: string | undefined,
  providerRefundId: string | undefined,
  key: string,
  fetchImpl: typeof fetch,
): Promise<PaystackRefundRow | null> {
  const url = providerRefundId
    ? `https://api.paystack.co/refund/${encodeURIComponent(providerRefundId)}`
    : `https://api.paystack.co/refund?reference=${encodeURIComponent(reference ?? "")}`;
  if (!providerRefundId && !reference) return null;
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const rows = listedRefunds(await response.json());
    return rows.find((row) => refundMatches(row, reference, providerRefundId)) ?? null;
  } catch {
    return null;
  }
}

/** Starts one test-mode Transfer. A live secret is refused before any request. */
export async function initiateTestTransfer(
  input: { amountPesewas: number; recipientCode: string; reference: string; reason?: string },
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; transferCode: string } | { ok: false; reason: string }> {
  const key = assertPaystackSecret(secret);
  const response = await fetchImpl("https://api.paystack.co/transfer", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      source: "balance",
      amount: input.amountPesewas,
      recipient: input.recipientCode,
      reference: input.reference,
      currency: "GHS",
      reason: input.reason ?? "My Ticket payout",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return { ok: false, reason: "transfer_failed" };
  const body = (await response.json()) as { data?: { transfer_code?: string } };
  if (!body.data?.transfer_code) return { ok: false, reason: "transfer_failed" };
  return { ok: true, transferCode: body.data.transfer_code };
}

/** Refunds a test charge. Refuses a live secret and never starts a transfer. */
export async function refundTestCharge(
  input: { reference: string; amountPesewas?: number; refundReference?: string; providerRefundId?: string },
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<RefundChargeResult> {
  const key = assertPaystackSecret(secret);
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
  if (response.ok) {
    let row: PaystackRefundRow | null = null;
    try {
      row = readRefundPayload(await response.json());
    } catch {
      row = null;
    }
    return resultFrom(row?.status, row?.id != null ? String(row.id) : null);
  }
  // 409 means this reference was already used. Read Paystack's status; it is not success by itself.
  if (response.status === 409) {
    const looked = await lookupPaystackRefund(input.refundReference, input.providerRefundId, key, fetchImpl);
    if (!looked?.status) {
      return {
        ok: false,
        existing: true,
        outcome: "unknown",
        providerStatus: null,
        providerRefundId: null,
        lastError: "unknown_provider_status",
      };
    }
    return resultFrom(looked.status, looked.id != null ? String(looked.id) : null, true);
  }
  if (response.status >= 500 || response.status === 408 || response.status === 429) {
    return { ok: false, outcome: "transport_failed", providerStatus: null, providerRefundId: null, lastError: null };
  }
  // Any other 4xx is Paystack rejecting this refund. 409 is handled above.
  if (response.status >= 400) {
    return resultFrom("failed", null);
  }
  return {
    ok: false,
    outcome: "unknown",
    providerStatus: null,
    providerRefundId: null,
    lastError: `http_${response.status}`,
  };
}

export type PaystackBalance = { ok: true; balancePesewas: number } | { ok: false };

/** Reads the GHS balance in pesewas. A missing row or a bad response is unknown, never zero. */
export async function fetchPaystackBalance(
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PaystackBalance> {
  const key = assertPaystackSecret(secret);
  let response: Response;
  try {
    response = await fetchImpl("https://api.paystack.co/balance", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false };
  }
  if (!response.ok) return { ok: false };
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false };
  }
  const data = body && typeof body === "object" && "data" in body ? (body as { data?: unknown }).data : null;
  const rows = Array.isArray(data) ? data : [];
  const ghs = rows.find(
    (row) => row && typeof row === "object" && (row as { currency?: unknown }).currency === "GHS",
  ) as { balance?: unknown } | undefined;
  const balance = ghs?.balance;
  if (typeof balance !== "number" || !Number.isInteger(balance) || balance < 0) return { ok: false };
  return { ok: true, balancePesewas: balance };
}

export function networkToProvider(network: string): "mtn" | "atl" | "vod" | null {
  if (network === "mtn") return "mtn";
  if (network === "telecel") return "vod";
  if (network === "at") return "atl";
  return null;
}
