import { headers } from "next/headers";

import { isLocalPreview } from "@/lib/checkout/memory";
import { formatCedis } from "@/lib/fees/quote";
import { createClient } from "@/lib/supabase/server";

export const MONEY_SUMMARY_TEST_ERROR_HEADER = "x-myticket-test-money-error";

export type PayoutRecipient = {
  label: string;
  network: string;
};

export type PayoutSummary = {
  heldPesewas: number;
  paidOutPesewas: number;
  inReviewPesewas: number;
  recipient: PayoutRecipient | null;
};

export type PayoutSummaryLoad =
  | { status: "ok"; summary: PayoutSummary }
  | { status: "error"; summary: null };

export type EventMoneyRow = {
  eventId: string;
  title: string;
  startsAt: string;
  ticketsSold: number;
  heldPesewas: number;
  displayPesewas?: number;
  status: "held" | "paid" | "in_review" | "recovered";
  reconcileMismatch: boolean;
  loadError?: boolean;
};

export function formatHeldRelease(endsAt: string | null | undefined): string {
  if (!endsAt) return "72 hours after your event ends";
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return "72 hours after your event ends";
  const release = new Date(end.getTime() + 72 * 60 * 60 * 1000);
  return `Paid ${release.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} if nothing is open`;
}

export function maskMomo(accountNumber: string | null | undefined): string {
  if (!accountNumber) return "MoMo account not set";
  const digits = accountNumber.replace(/\D/g, "");
  if (digits.length < 4) return "MoMo account";
  return `••• ${digits.slice(-4)}`;
}

export async function loadPayoutSummary(organizerId: string | undefined): Promise<PayoutSummaryLoad> {
  if (isLocalPreview()) {
    const h = await headers();
    if (h.get(MONEY_SUMMARY_TEST_ERROR_HEADER) === "1") {
      return { status: "error", summary: null };
    }
    return {
      status: "ok",
      summary: {
        heldPesewas: 275_000,
        paidOutPesewas: 0,
        inReviewPesewas: 0,
        recipient: { label: "MTN MoMo 024 ••• 0142 · Kwesi Asante", network: "mtn" },
      },
    };
  }
  if (!organizerId) {
    return {
      status: "ok",
      summary: { heldPesewas: 0, paidOutPesewas: 0, inReviewPesewas: 0, recipient: null },
    };
  }
  try {
    const supabase = await createClient();
    const { data: summary, error: summaryError } = await supabase.rpc("organizer_money_summary", {
      p_organizer_id: organizerId,
    });
    if (summaryError || summary == null) {
      return { status: "error", summary: null };
    }
    const row = summary as { held_pesewas: number; paid_out_pesewas: number; in_review_pesewas: number };
    const { data: accounts, error: accountError } = await supabase
      .from("payout_accounts")
      .select("account_name, account_number, network, status")
      .eq("organizer_id", organizerId)
      .eq("status", "verified")
      .limit(1);
    if (accountError) {
      return { status: "error", summary: null };
    }
    const account = accounts?.[0];
    const network =
      account?.network === "telecel" ? "Telecel Cash" : account?.network === "at" ? "AT Money" : "MTN MoMo";
    const recipient =
      account?.account_number && account?.account_name
        ? {
            label: `${network} ${maskMomo(account.account_number)} · ${account.account_name}`,
            network: account.network ?? "mtn",
          }
        : null;
    return {
      status: "ok",
      summary: {
        heldPesewas: row.held_pesewas ?? 0,
        paidOutPesewas: row.paid_out_pesewas ?? 0,
        inReviewPesewas: row.in_review_pesewas ?? 0,
        recipient,
      },
    };
  } catch {
    return { status: "error", summary: null };
  }
}

export async function loadPayoutHistory(
  organizerId: string | undefined,
  events: { id: string; title: string; startsAt: string; endsAt: string; status: string }[],
): Promise<EventMoneyRow[]> {
  if (isLocalPreview()) {
    const sample = events[0];
    return [
      {
        eventId: sample?.id ?? "sunset",
        title: sample?.title ?? "Accra Sunset Sessions",
        startsAt: sample?.startsAt ?? "2026-12-19T16:00:00.000Z",
        ticketsSold: 11,
        heldPesewas: 275_000,
        status: "held",
        reconcileMismatch: false,
      },
      {
        eventId: "past-paid",
        title: "Past event",
        startsAt: "2026-11-01T16:00:00.000Z",
        ticketsSold: 8,
        heldPesewas: 120_000,
        status: "paid",
        reconcileMismatch: false,
      },
      {
        eventId: "in-review",
        title: "Report or dispute open",
        startsAt: "2026-11-08T16:00:00.000Z",
        ticketsSold: 4,
        heldPesewas: 0,
        status: "in_review",
        reconcileMismatch: false,
      },
      {
        eventId: "recovered",
        title: "Refund recovered",
        startsAt: "2026-10-20T16:00:00.000Z",
        ticketsSold: 1,
        heldPesewas: -25_000,
        status: "recovered",
        reconcileMismatch: false,
      },
    ];
  }
  if (!organizerId) return [];
  const supabase = await createClient();
  const rows: EventMoneyRow[] = [];
  for (const event of events) {
    const { data, error } = await supabase.rpc("organizer_event_money", { p_event_id: event.id });
    if (error) {
      rows.push({
        eventId: event.id,
        title: event.title,
        startsAt: event.startsAt,
        ticketsSold: 0,
        heldPesewas: 0,
        status: "held",
        reconcileMismatch: false,
        loadError: true,
      });
      continue;
    }
    const row = data as {
      ok?: boolean;
      held_pesewas?: number;
      tickets_sold?: number;
      reconcile_mismatch?: boolean;
      paid_out_pesewas?: number;
      in_review_pesewas?: number;
      recovered_pesewas?: number;
      error?: string;
    } | null;
    if (!row?.ok) {
      if (row?.error === "not_found") continue;
      rows.push({
        eventId: event.id,
        title: event.title,
        startsAt: event.startsAt,
        ticketsSold: 0,
        heldPesewas: 0,
        status: "held",
        reconcileMismatch: false,
        loadError: true,
      });
      continue;
    }
    const heldPesewas = row.held_pesewas ?? 0;
    const paidOut = row.paid_out_pesewas ?? 0;
    const inReview = row.in_review_pesewas ?? 0;
    const recovered = row.recovered_pesewas ?? 0;
    const status =
      recovered > 0 && paidOut === 0 && heldPesewas === 0
        ? "recovered"
        : paidOut > 0 && heldPesewas === 0
          ? "paid"
          : inReview > 0
            ? "in_review"
            : "held";
    const displayPesewas =
      status === "paid" ? paidOut : status === "recovered" ? recovered : status === "in_review" ? inReview : heldPesewas;
    rows.push({
      eventId: event.id,
      title: event.title,
      startsAt: event.startsAt,
      ticketsSold: row.tickets_sold ?? 0,
      heldPesewas,
      displayPesewas,
      status,
      reconcileMismatch: Boolean(row.reconcile_mismatch),
    });
  }
  return rows.sort((a, b) => (a.startsAt < b.startsAt ? 1 : -1));
}

export async function loadEventMoney(eventId: string) {
  if (isLocalPreview()) {
    const h = await headers();
    if (h.get(MONEY_SUMMARY_TEST_ERROR_HEADER) === "1") {
      return { ok: false as const, error: true as const };
    }
    return {
      ok: true as const,
      heldPesewas: 275_000,
      ticketsSold: 11,
      faceSoldPesewas: 275_000,
      expectedHeldPesewas: 275_000,
      reconcileMismatch: false,
      totalCapacity: 300,
    };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("organizer_event_money", { p_event_id: eventId });
  if (error) {
    return { ok: false as const, error: true as const };
  }
  if (!data) {
    return { ok: false as const, error: true as const };
  }
  const row = data as {
    ok: boolean;
    held_pesewas: number;
    tickets_sold: number;
    face_sold_pesewas: number;
    expected_held_pesewas: number;
    reconcile_mismatch: boolean;
    error?: string;
  };
  if (!row.ok) {
    if (row.error === "not_found") return { ok: false as const };
    return { ok: false as const, error: true as const };
  }
  return {
    ok: true as const,
    heldPesewas: row.held_pesewas,
    ticketsSold: row.tickets_sold,
    faceSoldPesewas: row.face_sold_pesewas,
    expectedHeldPesewas: row.expected_held_pesewas,
    reconcileMismatch: row.reconcile_mismatch,
    totalCapacity: 0,
  };
}

export function heldHeadline(pesewas: number): string {
  return formatCedis(pesewas);
}