import { isLocalPreview } from "@/lib/checkout/memory";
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

export async function loadPayoutSnapshot(): Promise<PayoutSnapshot | null> {
  if (isLocalPreview()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_payout_snapshot");
  if (error || !data || typeof data !== "object") return { ok: false, error: "unavailable" };
  return data as PayoutSnapshot;
}
