"use server";

import { isConfigMissing } from "@/lib/env/myticket";
import { settleRefund } from "@/lib/payments/refund-retry";
import { deliverTicketEmail } from "@/lib/tickets/mail";
import { createClient } from "@/lib/supabase/server";

type RefundSettle = {
  refund_reference?: string;
  payment_reference?: string;
  amount_pesewas?: number;
};

type RpcResult = {
  ok?: boolean;
  error?: string;
  changes_left?: number;
  blocked?: string | null;
  title?: string;
  refund_reference?: string;
  payment_reference?: string;
  amount_pesewas?: number;
  refunds?: RefundSettle[];
};

/** A datetime-local value is the wall clock in Accra, which does not use daylight saving. */
function asAccraTimestamp(value: string): string {
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return `${value}:00+00:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value)) return `${value}+00:00`;
  return value;
}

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
      p_starts_at: asAccraTimestamp(input.startsAt),
      p_ends_at: asAccraTimestamp(input.endsAt),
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
): Promise<{ ok: boolean; error?: string; recorded?: boolean }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("choose_date_change", {
      p_ticket_ids: ticketIds,
      p_choice: choice,
    });
    if (error) return { ok: false, error: "unavailable" };
    const result = readResult(data);
    const rows = Array.isArray(result.refunds)
      ? result.refunds
      : result.refund_reference
        ? [result]
        : [];
    for (const row of rows) {
      if (!row.refund_reference?.startsWith("rf-") || !row.payment_reference) continue;
      await settleRefund({
        reference: row.payment_reference,
        amountPesewas: row.amount_pesewas,
        refundReference: row.refund_reference,
        reason: "date_change",
      });
    }
    return { ok: Boolean(result.ok), error: result.error, recorded: rows.length > 0 };
  } catch (error) {
    if (isConfigMissing(error)) return { ok: false, error: "config_missing" };
    return { ok: false, error: "unavailable" };
  }
}
