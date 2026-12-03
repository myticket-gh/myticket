"use server";

import { deliverTicketEmail } from "@/lib/tickets/mail";
import { createClient } from "@/lib/supabase/server";

type RpcResult = {
  ok?: boolean;
  error?: string;
  orders_refunded?: number;
  refund_total_pesewas?: number;
  title?: string;
  paid_orders?: number;
  refund_pesewas?: number;
  blocked?: string | null;
};

export type CancelSummary = {
  ok: boolean;
  title: string;
  paidOrders: number;
  refundPesewas: number;
  blocked: "ended" | "already_paid_out" | null;
  error?: string;
};

export type CancelDecision = {
  ok: boolean;
  error?: string;
  ordersRefunded?: number;
  refundPesewas?: number;
};

function readResult(data: unknown): RpcResult {
  if (!data || typeof data !== "object") return { ok: false, error: "unavailable" };
  return data as RpcResult;
}

function blockedOf(value: string | null | undefined): CancelSummary["blocked"] {
  if (value === "ended" || value === "already_paid_out") return value;
  return null;
}

export async function loadCancelSummary(eventId: string): Promise<CancelSummary> {
  const empty: CancelSummary = { ok: false, title: "", paidOrders: 0, refundPesewas: 0, blocked: null };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("cancel_event_summary", { p_event_id: eventId });
    if (error) return { ...empty, error: "unavailable" };
    const result = readResult(data);
    if (!result.ok) return { ...empty, error: result.error };
    return {
      ok: true,
      title: result.title ?? "",
      paidOrders: Number(result.paid_orders ?? 0),
      refundPesewas: Number(result.refund_pesewas ?? 0),
      blocked: blockedOf(result.blocked),
    };
  } catch {
    return empty;
  }
}

export async function requestCancelCode(eventId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("request_cancel_code", { p_event_id: eventId });
    if (error) return { ok: false, error: "unavailable" };
    const result = readResult(data);
    if (result.ok) {
      await deliverTicketEmail().catch(() => 0);
    }
    return { ok: Boolean(result.ok), error: result.error };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

export async function cancelOwnedEvent(input: {
  eventId: string;
  confirm: string;
  code: string;
}): Promise<CancelDecision> {
  if (input.confirm !== "CANCEL") return { ok: false, error: "confirm_required" };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("cancel_event", {
      p_event_id: input.eventId,
      p_confirm: input.confirm,
      p_code: input.code,
    });
    if (error) return { ok: false, error: "unavailable" };
    const result = readResult(data);
    return {
      ok: Boolean(result.ok),
      error: result.error,
      ordersRefunded: result.orders_refunded,
      refundPesewas: result.refund_total_pesewas,
    };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}
