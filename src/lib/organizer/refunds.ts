import { isLocalPreview } from "@/lib/checkout/memory";
import { formatCedis } from "@/lib/fees/quote";
import { createClient } from "@/lib/supabase/server";

export type RefundStatusLabel = "Refunded" | "In progress" | "Needs buyer";

export type EventRefundRow = {
  id: string;
  name: string;
  detail: string;
  amount: string;
  status: RefundStatusLabel;
};

export type EventRefundSummary = {
  refunded: number;
  inProgress: number;
  needsBuyer: number;
  total: number;
  refundedPesewas: number;
  totalPesewas: number;
  rows: EventRefundRow[];
  failed: boolean;
};

const EMPTY: EventRefundSummary = {
  refunded: 0,
  inProgress: 0,
  needsBuyer: 0,
  total: 0,
  refundedPesewas: 0,
  totalPesewas: 0,
  rows: [],
  failed: false,
};

export function refundStatusLabel(status: string, providerStatus: string | null): RefundStatusLabel {
  if (status === "succeeded" || providerStatus === "processed") return "Refunded";
  const attention = ["failed", "needs_attention", "needs-attention"];
  if (attention.includes(status) || (providerStatus !== null && attention.includes(providerStatus))) return "Needs buyer";
  return "In progress";
}

export { formatCedis as formatRefundCedis };

/** Real refunds for one organiser event, read through RLS as the signed-in organiser. */
export async function loadEventRefunds(eventId: string): Promise<EventRefundSummary> {
  if (isLocalPreview()) return EMPTY;
  try {
    const supabase = await createClient();
    const { data: orders, error: ordersError } = await supabase
      .from("orders")
      .select("id, buyer_name")
      .eq("event_id", eventId);
    if (ordersError) return { ...EMPTY, failed: true };
    const orderIds = (orders ?? []).map((order) => order.id);
    if (orderIds.length === 0) return EMPTY;
    const names = new Map((orders ?? []).map((order) => [order.id, order.buyer_name]));
    const { data: refunds, error } = await supabase
      .from("refunds")
      .select("id, order_id, amount_pesewas, status, provider_status, reason, created_at")
      .in("order_id", orderIds)
      .order("created_at", { ascending: false });
    if (error) return { ...EMPTY, failed: true };
    const summary: EventRefundSummary = { ...EMPTY, rows: [] };
    for (const refund of refunds ?? []) {
      const status = refundStatusLabel(refund.status, refund.provider_status);
      const amount = refund.amount_pesewas ?? 0;
      summary.total += 1;
      summary.totalPesewas += amount;
      if (status === "Refunded") {
        summary.refunded += 1;
        summary.refundedPesewas += amount;
      } else if (status === "Needs buyer") summary.needsBuyer += 1;
      else summary.inProgress += 1;
      const buyer = (refund.order_id && names.get(refund.order_id)) || "Buyer";
      summary.rows.push({
        id: refund.id,
        name: buyer,
        detail: refund.reason ? refund.reason.replace(/_/g, " ") : "Ticket refund",
        amount: formatCedis(amount),
        status,
      });
    }
    return summary;
  } catch {
    return { ...EMPTY, failed: true };
  }
}
