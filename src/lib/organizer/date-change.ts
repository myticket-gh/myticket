"use server";

import { deliverTicketEmail } from "@/lib/tickets/mail";
import { settleRefund } from "@/lib/payments/refund-retry";
import { createClient } from "@/lib/supabase/server";

type RpcResult = {
  ok?: boolean;
  error?: string;
  changes_left?: number;
  blocked?: string | null;
  title?: string;
  refund_reference?: string;
  payment_reference?: string;
  amount_pesewas?: number;
};

export type DateChangeSummary = {
  ok: boolean;
  title: string;
  changesLeft: number;
  blocked: boolean;
  error?: string;
};

function readResult(data: unknown): RpcResult {
  if (!data || typeof data !== "object") return { ok: false, error: "unavailable" };
  return data as RpcResult;
}

export async function loadDateChangeSummary(eventId: string): Promise<DateChangeSummary> {
  const empty: DateChangeSummary = { ok: false, title: "", changesLeft: 2, blocked: false };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("date_change_summary", { p_event_id: eventId });
    if (error) return { ...empty, error: "unavailable" };
    const result = readResult(data);
    if (!result.ok) return { ...empty, error: result.error };
    return {
      ok: true,
      title: result.title ?? "",
      changesLeft: Number(result.changes_left ?? 0),
      blocked: result.blocked === "contact_support",
    };
  } catch {
    return empty;
  }
}

export async function requestDateChangeCode(eventId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("request_date_change_code", { p_event_id: eventId });
    if (error) return { ok: false, error: "unavailable" };
    const result = readResult(data);
    if (result.ok) await deliverTicketEmail().catch(() => 0);
    return { ok: Boolean(result.ok), error: result.error };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

export async function moveEventDate(input: {
  eventId: string;
  code: string;
  startsAt: string;
  endsAt: string;
}): Promise<{ ok: boolean; error?: string; changesLeft?: number }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("change_event_date", {
      p_event_id: input.eventId,
      p_code: input.code,
      p_starts_at: input.startsAt,
      p_ends_at: input.endsAt,
    });
    if (error) return { ok: false, error: "unavailable" };
    const result = readResult(data);
    if (result.ok) await deliverTicketEmail().catch(() => 0);
    return { ok: Boolean(result.ok), error: result.error, changesLeft: result.changes_left };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

export async function chooseDateChange(
  ticketIds: string[],
  choice: "keep" | "refund",
): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("choose_date_change", {
      p_ticket_ids: ticketIds,
      p_choice: choice,
    });
    if (error) return { ok: false, error: "unavailable" };
    const result = readResult(data);
    if (result.ok && result.refund_reference?.startsWith("rf-") && result.payment_reference) {
      await settleRefund({
        reference: result.payment_reference,
        amountPesewas: result.amount_pesewas,
        refundReference: result.refund_reference,
        reason: "date_change",
      });
    }
    return { ok: Boolean(result.ok), error: result.error };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}
