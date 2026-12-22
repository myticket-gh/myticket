import { isLocalPreview } from "@/lib/checkout/memory";
import { createServiceClient } from "@/lib/supabase/server";

import { memoryMarkPaid } from "./store";

export async function markFeaturedPaidFromVerify(
  reference: string,
  amount: number,
  currency: string,
): Promise<{ ok: boolean; result: string; receiptCode?: string }> {
  if (isLocalPreview()) {
    const marked = memoryMarkPaid(reference, amount, currency);
    if (!marked.ok) return { ok: false, result: marked.error };
    return { ok: true, result: marked.result, receiptCode: marked.receiptCode };
  }
  const service = createServiceClient();
  if (!service) return { ok: false, result: "unconfigured" };
  const { data, error } = await service.rpc("mark_featured_paid", {
    p_reference: reference,
    p_amount: amount,
    p_currency: currency,
  });
  if (error) throw new Error("mark_featured_paid_failed");
  const row = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  return {
    ok: row.ok === true,
    result: String(row.result ?? row.error ?? "unverified"),
    receiptCode: typeof row.receipt_code === "string" ? row.receipt_code : undefined,
  };
}
