import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { requirePaystackSecret } from "@/lib/env/myticket";
import { asSqlRpc, asSqlRpcOptional } from "@/lib/supabase/sql-rpc-null";
import { createClient, createServiceClient } from "@/lib/supabase/server";

import { refundTestCharge, type RefundProviderOutcome } from "./paystack";

export function nextRefundTryAt(tries: number, now: number): number {
  const minutes = Math.min(60, 2 ** Math.max(tries, 1));
  return now + minutes * 60_000;
}

const KNOWN_PROVIDER = new Set(["failed", "needs-attention", "processed"]);

/** In flight or already processed. A duplicate reference alone is not success. */
export function refundChargeSucceeded(result: { ok: boolean; existing?: boolean; outcome?: string }): boolean {
  if (result.outcome === "in_flight" || result.outcome === "succeeded") return true;
  if (result.outcome) return false;
  return result.ok === true;
}

type ChargedRefund = {
  ok: boolean;
  existing: boolean;
  refundReference: string | null;
  outcome: RefundProviderOutcome | "no_reference";
  providerStatus: string | null;
  providerRefundId: string | null;
  lastError: string | null;
};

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
  providerRefundId?: string | null;
}): Promise<ChargedRefund> {
  const refundReference = await stableRefundReference(input.reference, input.refundReference);
  const empty = {
    ok: false,
    existing: false,
    providerStatus: null,
    providerRefundId: null,
    lastError: null,
  };
  if (!refundReference) return { ...empty, refundReference: null, outcome: "no_reference" };
  const secret = requirePaystackSecret();
  if (!secret) return { ...empty, refundReference, outcome: "transport_failed" };
  try {
    const result = await refundTestCharge(
      {
        reference: input.reference,
        amountPesewas: input.amountPesewas,
        refundReference,
        providerRefundId: input.providerRefundId ?? undefined,
      },
      secret,
    );
    return {
      ok: result.ok,
      existing: result.existing === true,
      refundReference,
      outcome: result.outcome,
      providerStatus: result.providerStatus,
      providerRefundId: result.providerRefundId,
      lastError: result.lastError,
    };
  } catch {
    return { ...empty, refundReference, outcome: "transport_failed" };
  }
}

export async function settleRefund(input: {
  reference: string;
  amountPesewas?: number;
  refundReference?: string | null;
  providerStatus?: string | null;
  providerRefundId?: string | null;
  reason?: string;
}): Promise<ChargedRefund["outcome"] | "skipped"> {
  if (!requirePaystackSecret()) return "skipped";
  if (input.providerStatus && KNOWN_PROVIDER.has(input.providerStatus)) return "skipped";
  const stop = await openPostReleaseRefund(input);
  if (stop === "blocked") {
    await notePostReleaseStopBlocked(input.reference);
    return "skipped";
  }
  if (stop === "retry") return "skipped";
  if (stop === "opened" && input.reason !== "retry") return "skipped";
  const charged = await chargeRefund(input);
  if (!charged.refundReference) {
    await noteMissingRefundReference(input);
    return "no_reference";
  }
  if (isLocalPreview()) {
    settleMemory(input, charged);
    return charged.outcome;
  }
  await settleSql(input, charged);
  return charged.outcome;
}

type PostReleaseStop = "opened" | "continue" | "blocked" | "retry";

// The stored daily balance is not passed here (D-192, proposed). A figure older
// than a day could push part of a refund into needs_attention. Null keeps today's rule.
async function openPostReleaseRefund(input: { reference: string; amountPesewas?: number }): Promise<PostReleaseStop> {
  if (isLocalPreview()) return "continue";
  const supabase = createServiceClient();
  if (!supabase) return "continue";
  const { data, error } = await supabase.rpc("record_post_release_refund_for_payment", {
    p_reference: input.reference,
    p_amount: input.amountPesewas ?? 0,
    p_paystack_balance: asSqlRpc<number>(null),
  });
  if (error) return (await postReleaseStopEscalates(input.reference)) ? "blocked" : "retry";
  if (!data || typeof data !== "object") return "blocked";
  if ("ok" in data && (data as { ok?: boolean }).ok === true) return "opened";
  const reason = "error" in data ? String((data as { error?: unknown }).error) : "";
  if (reason === "not_released" || reason === "not_found") return "continue";
  if ("ok" in data && (data as { ok?: boolean }).ok === false) return "blocked";
  return "blocked";
}

async function postReleaseStopEscalates(reference: string): Promise<boolean> {
  const supabase = createServiceClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("note_post_release_stop_error", { p_reference: reference });
  if (error || !data || typeof data !== "object") return true;
  return (data as { escalate?: unknown }).escalate !== false;
}

async function notePostReleaseStopBlocked(reference: string) {
  const supabase = createServiceClient();
  if (!supabase) return;
  await supabase.rpc("note_post_release_stop_blocked", { p_reference: reference });
}

function settleMemory(
  input: { reference: string; amountPesewas?: number; reason?: string },
  charged: ChargedRefund,
) {
  const job = memoryStore().refundRetries.find((item) => item.reference === input.reference && item.status === "failed");
  if (job && charged.refundReference) job.refundReference = charged.refundReference;
  if (charged.outcome === "provider_failed") {
    const lastError = "provider_refund_failed";
    if (job) {
      job.status = "needs_attention";
      job.lastError = lastError;
      job.nextTryAt = Number.MAX_SAFE_INTEGER;
      return;
    }
    memoryStore().refundRetries.push({
      reference: input.reference,
      amountPesewas: input.amountPesewas ?? 0,
      reason: input.reason ?? "refund",
      status: "needs_attention",
      tries: 0,
      nextTryAt: Number.MAX_SAFE_INTEGER,
      refundReference: charged.refundReference ?? undefined,
      lastError,
    });
    return;
  }
  if ((charged.outcome === "in_flight" || charged.outcome === "succeeded") && job) {
    job.status = charged.outcome === "succeeded" ? "succeeded" : "sent";
    return;
  }
  if (charged.outcome === "unknown") {
    if (job) job.lastError = charged.lastError ?? "unknown_provider_status";
    return;
  }
  if (charged.outcome === "transport_failed" && !job) {
    recordRefundFailure(input.reference, input.amountPesewas ?? 0, input.reason ?? "refund", Date.now(), charged.refundReference ?? undefined);
  }
}

async function settleSql(
  input: { reference: string; amountPesewas?: number },
  charged: ChargedRefund,
) {
  const supabase = createServiceClient();
  if (!supabase) return;
  const notedReference = charged.refundReference?.startsWith("rf-") ? charged.refundReference : input.reference;
  try {
    if (charged.outcome === "provider_failed" || charged.outcome === "succeeded" || charged.outcome === "in_flight") {
      await supabase.rpc("apply_refund_event", {
        p_reference: notedReference,
        p_provider_refund_id: charged.providerRefundId ?? "",
        p_provider_status: charged.providerStatus ?? "",
        p_amount: asSqlRpcOptional(input.amountPesewas ?? null),
      });
    }
    if (charged.outcome === "in_flight") {
      await supabase.rpc("note_refund_result", {
        p_reference: notedReference,
        p_amount: asSqlRpcOptional(input.amountPesewas ?? null),
        p_ok: true,
      });
    } else if (charged.outcome === "transport_failed") {
      await supabase.rpc("note_refund_result", {
        p_reference: notedReference,
        p_amount: asSqlRpcOptional(input.amountPesewas ?? null),
        p_ok: false,
      });
    } else if (charged.outcome === "unknown") {
      await supabase.rpc("note_refund_result", {
        p_reference: notedReference,
        p_amount: asSqlRpcOptional(input.amountPesewas ?? null),
        p_ok: false,
        p_error: "unknown_provider_status",
      });
    }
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
      p_amount: asSqlRpcOptional(input.amountPesewas ?? null),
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
  const secret = requirePaystackSecret();
  if (!secret) return { retried: 0 };
  if (isLocalPreview()) {
    let retried = 0;
    for (const job of memoryStore().refundRetries) {
      if (job.status !== "failed") continue;
      const due = job.nextTryAt <= now;
      // One look before the backoff, so an already-used reference is not left failed.
      if (!due && job.probed) continue;
      retried += 1;
      const outcome = await settleRefund({
        reference: job.reference,
        amountPesewas: job.amountPesewas,
        refundReference: job.refundReference,
        reason: job.reason,
      });
      if (job.status !== "failed") continue;
      if (outcome === "unknown") continue;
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
    const providerStatus = "provider_status" in row && typeof row.provider_status === "string" ? row.provider_status : undefined;
    if (providerStatus && KNOWN_PROVIDER.has(providerStatus)) continue;
    const reference = String(row.reference);
    const amount = "amount_pesewas" in row ? Number(row.amount_pesewas) : undefined;
    const refundReference = "refund_reference" in row && typeof row.refund_reference === "string" ? row.refund_reference : undefined;
    const providerRefundId = "provider_refund_id" in row && typeof row.provider_refund_id === "string" ? row.provider_refund_id : undefined;
    retried += 1;
    await settleRefund({
      reference,
      amountPesewas: amount,
      refundReference,
      providerRefundId,
      reason: "retry",
    });
  }
  return { retried };
}

export async function listFailedRefunds(): Promise<{ reference: string; amountPesewas: number; tries: number; status: string }[]> {
  if (isLocalPreview()) {
    return memoryStore()
      .refundRetries.filter(
        (job) => job.status === "failed" || (job.status === "needs_attention" && job.lastError === "provider_refund_failed"),
      )
      .map((job) => ({ reference: job.reference, amountPesewas: job.amountPesewas, tries: job.tries, status: job.status }));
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
        status: "status" in row && row.status != null ? String(row.status) : "failed",
      },
    ];
  });
}
