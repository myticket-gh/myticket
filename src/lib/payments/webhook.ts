import { assertPaystackSecret, paystackSignature, signaturesMatch, type VerifiedCharge } from "./paystack";

export type MarkPaidResult = {
  ok: boolean;
  result: string;
  refund_pesewas?: number;
  includes_fees?: boolean;
};

export async function handlePaystackWebhook(input: {
  rawBody: string;
  signature: string | null;
  secret: string | undefined;
  remember: (providerEventId: string) => Promise<"new" | "replay">;
  verify: (reference: string) => Promise<VerifiedCharge | { ok: false; reason: string }>;
  verifyTransfer?: (reference: string) => Promise<{ ok: true; status: string; reference: string } | { ok: false; reason: string }>;
  markPaid: (reference: string, amountPesewas: number, currency: string) => Promise<MarkPaidResult>;
  refund?: (reference: string, amountPesewas: number | undefined) => Promise<void>;
  applyRefund?: (input: {
    reference: string;
    providerRefundId: string;
    status: string;
    amount: number | null;
  }) => Promise<void>;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  let secret: string;
  try {
    secret = assertPaystackSecret(input.secret);
  } catch {
    return { status: 401, body: { error: "unauthorized" } };
  }

  const expected = paystackSignature(input.rawBody, secret);
  if (!signaturesMatch(expected, input.signature)) {
    return { status: 401, body: { error: "unauthorized" } };
  }

  let parsed: { event?: string; data?: { id?: number | string; reference?: string; status?: string; amount?: number } };
  try {
    parsed = JSON.parse(input.rawBody) as typeof parsed;
  } catch {
    return { status: 400, body: { error: "bad_body" } };
  }

  const providerEventId =
    parsed.event && parsed.data?.id != null
      ? `${parsed.event}:${String(parsed.data.id)}:${parsed.data.status ?? ""}`
      : "";
  if (!providerEventId) return { status: 200, body: { ignored: true } };

  const memory = await input.remember(providerEventId);
  if (memory === "replay") return { status: 200, body: { replay: true } };

  if (parsed.event?.startsWith("transfer.") && parsed.data?.reference) {
    let verified: { ok: true; status?: string; reference: string } | { ok: false; reason: string };
    try {
      verified = input.verifyTransfer
        ? await input.verifyTransfer(parsed.data.reference)
        : await input.verify(parsed.data.reference);
    } catch {
      return { status: 503, body: { transfer: "unverified" } };
    }
    const outcome = verified.ok
      ? "status" in verified
        ? verified.status
        : ""
      : verified.reason;
    if (outcome === "pending") return { status: 200, body: { transfer: "pending", retry: false } };
    if (outcome === "success" || outcome === "failed" || outcome === "reversed") {
      return { status: 200, body: { transfer: outcome, retry: false } };
    }
    if (outcome === "mismatch" && input.verifyTransfer) {
      return { status: 200, body: { transfer: "needs_attention", retry: false } };
    }
    return { status: 503, body: { transfer: "unverified" } };
  }

  if (parsed.event?.startsWith("refund.") && input.applyRefund && parsed.data?.reference) {
    await input.applyRefund({
      reference: parsed.data.reference,
      providerRefundId: parsed.data.id != null ? String(parsed.data.id) : "",
      status: parsed.data.status ?? "",
      amount: typeof parsed.data.amount === "number" ? parsed.data.amount : null,
    });
    return { status: 200, body: { ok: true } };
  }

  if (parsed.event !== "charge.success" || parsed.data?.status !== "success" || !parsed.data.reference) {
    return { status: 200, body: { ignored: true } };
  }

  let verified: VerifiedCharge | { ok: false; reason: string };
  try {
    verified = await input.verify(parsed.data.reference);
  } catch {
    return { status: 503, body: { verified: false, retry: true } };
  }
  if (!verified.ok) {
    if (verified.reason === "verify_failed") {
      return { status: 503, body: { verified: false, retry: true } };
    }
    return { status: 200, body: { verified: false } };
  }

  let marked: MarkPaidResult;
  try {
    marked = await input.markPaid(verified.reference, verified.amountPesewas, verified.currency);
  } catch {
    return { status: 503, body: { error: "unavailable" } };
  }
  const refundable =
    marked.result === "late_refund" ||
    marked.result === "duplicate_refund" ||
    marked.result === "coupon_exhausted" ||
    (marked.result === "amount_mismatch" && typeof marked.refund_pesewas === "number");
  if (refundable && input.refund) await input.refund(verified.reference, marked.refund_pesewas);
  return { status: 200, body: { result: marked.result } };
}
