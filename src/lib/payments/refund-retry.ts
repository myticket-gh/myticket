import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { createClient, createServiceClient } from "@/lib/supabase/server";

import { refundTestCharge } from "./paystack";

export function nextRefundTryAt(tries: number, now: number): number {
  const minutes = Math.min(60, 2 ** Math.max(tries, 1));
  return now + minutes * 60_000;
}

/** A Paystack 409 is the same refund, not a failure. */
export function refundChargeSucceeded(result: { ok: boolean; existing?: boolean }): boolean {
  return result.ok || result.existing === true;
}

export async function stableRefundReference(paymentReference: string, explicit?: string | null): Promise<string | null> {
  if (explicit?.startsWith("rf-")) return explicit;
  if (!isLocalPreview()) {
    const supabase = createServiceClient();
    if (!supabase) return null;
    try {
      const looked = await supabase.rpc("refund_reference_for_payment", { p_reference: paymentReference });
      if (typeof looked?.data === "string" && looked.data.startsWith("rf-")) return looked.data;
    } catch {
      return null;
    }
  }
  return null;
}

export async function chargeRefund(input: {
  reference: string;
  amountPesewas?: number;
  refundReference?: string | null;
}): Promise<{ ok: boolean; existing: boolean; refundReference: string | null }> {
  const refundReference = await stableRefundReference(input.reference, input.refundReference);
  if (!refundReference) return { ok: false, existing: false, refundReference: null };
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return { ok: false, existing: false, refundReference };
  try {
    const result = await refundTestCharge(
      { reference: input.reference, amountPesewas: input.amountPesewas, refundReference },
      secret,
    );
    return { ok: result.ok, existing: "existing" in result && result.existing === true, refundReference };
  } catch {
    return { ok: false, existing: false, refundReference };
  }
}

export async function settleRefund(input: {
  reference: string;
  amountPesewas?: number;
  refundReference?: string | null;
  reason?: string;
}): Promise<void> {
  if (!process.env.PAYSTACK_SECRET_KEY) return;
  const charged = await chargeRefund(input);
  if (!charged.refundReference) {
    await noteMissingRefundReference(input);
    return;
  }
  const succeeded = refundChargeSucceeded(charged);
  if (isLocalPreview()) {
    const job = memoryStore().refundRetries.find((item) => item.reference === input.reference && item.status === "failed");
    if (job) job.refundReference = charged.refundReference;
    if (succeeded && job) {
      job.status = charged.existing ? "recorded" : "sent";
      if (charged.existing) job.nextTryAt = Date.now();
    }
    if (succeeded || job) return;
    recordRefundFailure(input.reference, input.amountPesewas ?? 0, input.reason ?? "refund", Date.now(), charged.refundReference);
    return;
  }
  const supabase = createServiceClient();
  if (!supabase) return;
  try {
    const notedReference = charged.refundReference?.startsWith("rf-") ? charged.refundReference : input.reference;
    await supabase.rpc("note_refund_result", {
      p_reference: notedReference,
      p_amount: input.amountPesewas ?? null,
      p_ok: succeeded,
    });
  } catch {
    return;
  }
}

async function noteMissingRefundReference(input: { reference: string; amountPesewas?: number; reason?: string }) {
  if (isLocalPreview()) {
    const existing = memoryStore().refundRetries.find((job) => job.reference === input.reference);
    if (existing) {
      existing.status = "needs_attention";
      existing.lastError = "missing_refund_reference";
      return;
    }
    memoryStore().refundRetries.push({
      reference: input.reference,
      amountPesewas: input.amountPesewas ?? 0,
      reason: input.reason ?? "refund",
      status: "needs_attention",
      tries: 0,
      nextTryAt: Number.MAX_SAFE_INTEGER,
      lastError: "missing_refund_reference",
    });
    return;
  }
  const supabase = createServiceClient();
  if (!supabase) return;
  try {
    await supabase.rpc("note_refund_result", {
      p_reference: input.reference,
      p_amount: input.amountPesewas ?? null,
      p_ok: false,
      p_error: "missing_refund_reference",
    });
  } catch {
    return;
  }
}

export function recordRefundFailure(
  reference: string,
  amountPesewas: number,
  reason: string,
  now = Date.now(),
  refundReference?: string,
) {
  const existing = memoryStore().refundRetries.find((job) => job.reference === reference && job.status === "failed");
  if (existing) {
    existing.tries += 1;
    existing.amountPesewas = amountPesewas;
    existing.nextTryAt = nextRefundTryAt(existing.tries, now);
    if (refundReference) existing.refundReference = refundReference;
    return;
  }
  memoryStore().refundRetries.push({
    reference,
    amountPesewas,
    reason,
    status: "failed",
    tries: 1,
    nextTryAt: nextRefundTryAt(1, now),
    refundReference,
  });
}

export async function retryFailedRefunds(now = Date.now()) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return { retried: 0 };
  if (isLocalPreview()) {
    let retried = 0;
    for (const job of memoryStore().refundRetries) {
      if (job.status !== "failed") continue;
      const due = job.nextTryAt <= now;
      // One look before the backoff, so an already-used reference is not left failed.
      if (!due && job.probed) continue;
      retried += 1;
      await settleRefund({
        reference: job.reference,
        amountPesewas: job.amountPesewas,
        refundReference: job.refundReference,
        reason: job.reason,
      });
      if (job.status !== "failed") continue;
      if (!due) {
        job.probed = true;
        continue;
      }
      job.tries += 1;
      job.nextTryAt = nextRefundTryAt(job.tries, now);
    }
    return { retried };
  }

  const supabase = createServiceClient();
  if (!supabase) return { retried: 0 };
  const pending = await supabase.rpc("list_due_refunds");
  const rows = Array.isArray(pending.data) ? pending.data : [];
  let retried = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object" || !("reference" in row)) continue;
    const reference = String(row.reference);
    const amount = "amount_pesewas" in row ? Number(row.amount_pesewas) : undefined;
    const refundReference = "refund_reference" in row && typeof row.refund_reference === "string" ? row.refund_reference : undefined;
    retried += 1;
    await settleRefund({ reference, amountPesewas: amount, refundReference, reason: "retry" });
  }
  return { retried };
}

export async function listFailedRefunds(): Promise<{ reference: string; amountPesewas: number; tries: number }[]> {
  if (isLocalPreview()) {
    return memoryStore()
      .refundRetries.filter((job) => job.status === "failed")
      .map((job) => ({ reference: job.reference, amountPesewas: job.amountPesewas, tries: job.tries }));
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_failed_refunds");
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    if (!row || typeof row !== "object" || !("reference" in row)) return [];
    return [
      {
        reference: String(row.reference),
        amountPesewas: "amount_pesewas" in row ? Number(row.amount_pesewas) : 0,
        tries: "tries" in row ? Number(row.tries) : 0,
      },
    ];
  });
}
