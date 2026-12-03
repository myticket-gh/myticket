import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { createClient, createServiceClient } from "@/lib/supabase/server";

import { refundTestCharge } from "./paystack";

export function nextRefundTryAt(tries: number, now: number): number {
  const minutes = Math.min(60, 2 ** Math.max(tries, 1));
  return now + minutes * 60_000;
}

export function recordRefundFailure(reference: string, amountPesewas: number, reason: string, now = Date.now()) {
  const existing = memoryStore().refundRetries.find((job) => job.reference === reference && job.status === "failed");
  if (existing) {
    existing.tries += 1;
    existing.amountPesewas = amountPesewas;
    existing.nextTryAt = nextRefundTryAt(existing.tries, now);
    return;
  }
  memoryStore().refundRetries.push({
    reference,
    amountPesewas,
    reason,
    status: "failed",
    tries: 1,
    nextTryAt: nextRefundTryAt(1, now),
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
      try {
        const result = await refundTestCharge({ reference: job.reference, amountPesewas: job.amountPesewas }, secret);
        if ("existing" in result && result.existing) {
          job.status = "recorded";
          job.nextTryAt = now;
          continue;
        }
        if (result.ok) {
          job.status = "sent";
          continue;
        }
      } catch {
        // The next attempt waits longer.
      }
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
    let ok = false;
    try {
      const result = await refundTestCharge({ reference, amountPesewas: amount, refundReference }, secret);
      if ("existing" in result && result.existing) {
        await supabase.rpc("note_refund_result", { p_reference: reference, p_amount: amount ?? null, p_ok: true });
        continue;
      }
      ok = result.ok;
    } catch {
      ok = false;
    }
    await supabase.rpc("note_refund_result", { p_reference: reference, p_amount: amount ?? null, p_ok: ok });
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
