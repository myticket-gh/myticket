import { isLocalPreview } from "@/lib/checkout/memory";
import { rpcDynamic } from "@/lib/supabase/rpc-dynamic";
import { createClient } from "@/lib/supabase/server";

export type PayoutTransferRow = {
  reference: string | null;
  status: string | null;
  amount_pesewas: number | null;
  organizer: string | null;
  organizer_id?: string | null;
  event_id?: string | null;
  event_title?: string | null;
};

export type PayoutReviewRow = {
  event_id: string | null;
  amount_pesewas: number | null;
  organizer: string | null;
  organizer_id?: string | null;
  event_title?: string | null;
};

export type PayoutFreezeRow = {
  organizer_id: string | null;
  event_id: string | null;
  organizer: string | null;
  event_title: string | null;
  source?: string | null;
};

export type PayoutSnapshot = {
  ok: boolean;
  error?: string;
  paused?: boolean;
  release_enabled?: boolean;
  sent_today_pesewas?: number;
  transfers?: PayoutTransferRow[];
  in_review?: PayoutReviewRow[];
  freezes?: PayoutFreezeRow[];
};

export type RefundAttentionRefund = {
  refund_id: string;
  event_title: string | null;
  buyer_name: string | null;
  amount_pesewas: number | null;
  link: string | null;
};

export type RefundAttentionSubmission = {
  submission_id: string;
  network: string | null;
  phone_masked: string | null;
  account_name: string | null;
  order_name: string | null;
  name_matches: boolean | null;
  amount_pesewas: number | null;
  status: string | null;
};

export type RefundAttention = {
  ok: boolean;
  error?: string;
  refunds?: RefundAttentionRefund[];
  submissions?: RefundAttentionSubmission[];
};

export type PaystackBalanceView = {
  ok: boolean;
  error?: string;
  state?: string;
  stale?: boolean;
  balance_pesewas?: number | null;
  held_pesewas?: number | null;
  open_refund_pesewas?: number | null;
  low?: boolean | null;
};

async function loadRpc<T>(fn: string): Promise<T | null> {
  if (isLocalPreview()) return null;
  const supabase = await createClient();
  const { data, error } = await rpcDynamic(supabase, fn);
  if (error || !data || typeof data !== "object") return { ok: false } as T;
  return data as T;
}

export function loadRefundAttention(): Promise<RefundAttention | null> {
  return loadRpc<RefundAttention>("admin_refund_attention");
}

export function loadPaystackBalance(): Promise<PaystackBalanceView | null> {
  return loadRpc<PaystackBalanceView>("admin_paystack_balance_view");
}

export type LimitAutoRule = {
  ok: boolean;
  enabled: boolean;
  error?: string;
};

export async function loadLimitAutoRule(): Promise<LimitAutoRule> {
  if (isLocalPreview()) return { ok: false, enabled: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("limit_auto_rule_view");
  if (error || !data || typeof data !== "object") return { ok: false, enabled: false };
  const row = data as { ok?: boolean; enabled?: boolean };
  return { ok: row.ok === true, enabled: row.ok === true && row.enabled === true };
}

export async function loadPayoutSnapshot(): Promise<PayoutSnapshot | null> {
  if (isLocalPreview()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_payout_snapshot");
  if (error || !data || typeof data !== "object") return { ok: false, error: "unavailable" };
  return data as PayoutSnapshot;
}
