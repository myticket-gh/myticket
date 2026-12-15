import { redirect } from "next/navigation";

import { isLocalPreview } from "@/lib/checkout/memory";
import { eventIcsHref } from "@/lib/events/calendar";
import { createClient } from "@/lib/supabase/server";

import {
  formatDetailWhen,
  isPastOrder,
  posterToneFor,
  readBuyerOrder,
  receiptFromOrder,
  sampleCancel,
  sampleList,
  sampleReceipt,
  shapeBuyerOrders,
  type BuyerOrderRow,
  type CancelView,
  type ReceiptView,
  type TicketHrefs,
  type TicketListView,
} from "./my-tickets";

function liveHrefs(): TicketHrefs {
  return {
    upcoming: "/tickets",
    past: "/tickets/past",
    find: "/find",
    events: "/search",
    back: "/",
    open: (reference) => `/c/${encodeURIComponent(reference)}/ticket`,
    wallet: (reference) => `/c/${encodeURIComponent(reference)}/ticket`,
    receipt: (reference) => `/tickets/${encodeURIComponent(reference)}/receipt`,
  };
}

function sampleMode(sample: string | undefined, mode: TicketListView["mode"]): TicketListView {
  if (sample === "empty") return sampleList("empty", false);
  if (sample === "loading") return sampleList("loading", false);
  return sampleList(mode, false);
}

async function signedInOrders(): Promise<BuyerOrderRow[] | "signin"> {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return "signin";
  const { data, error } = await supabase.rpc("buyer_my_tickets");
  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) return [];
  const rows: BuyerOrderRow[] = [];
  for (const item of data) {
    const row = readBuyerOrder(item);
    if (row) rows.push(row);
  }
  return rows;
}

export async function loadTicketList(sample: string | undefined, mode: "upcoming" | "past"): Promise<TicketListView | "signin"> {
  if (isLocalPreview()) return sampleMode(sample, mode);
  const rows = await signedInOrders();
  if (rows === "signin") return "signin";
  const view = shapeBuyerOrders(rows, Date.now(), liveHrefs(), true);
  return { ...view, mode: view.mode === "empty" ? "empty" : mode, backHref: mode === "past" ? "/tickets" : "/" };
}

export async function loadReceipt(reference: string): Promise<ReceiptView | "signin" | null> {
  if (isLocalPreview()) return sampleReceipt(false);
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return "signin";
  const { data, error } = await supabase.rpc("buyer_receipt", { p_reference: reference });
  if (error) throw new Error(error.message);
  if (!data || typeof data !== "object" || (data as { ok?: boolean }).ok !== true) return null;
  const row = readBuyerOrder(data);
  if (!row || row.buyerTotalPesewas <= 0) return null;
  return receiptFromOrder(row, "/tickets/past");
}

export async function loadCancel(reference: string, error: boolean): Promise<CancelView | null> {
  if (isLocalPreview()) {
    if (reference !== "free_carols") return null;
    return { ...sampleCancel(false, ""), error };
  }
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect(`/auth/sign-in?returnTo=${encodeURIComponent(`/c/${reference}/ticket?cancel=1`)}`);
  const { data, error: rpcError } = await supabase.rpc("buyer_receipt", { p_reference: reference });
  if (rpcError) throw new Error(rpcError.message);
  if (!data || typeof data !== "object" || (data as { ok?: boolean }).ok !== true) return null;
  const row = readBuyerOrder(data);
  if (!row || row.buyerTotalPesewas !== 0 || row.orderStatus !== "paid" || row.allVoided) return null;
  if (isPastOrder(row, Date.now())) return null;
  const starts = row.startsAt ?? new Date().toISOString();
  const ends = row.endsAt ?? new Date(new Date(starts).getTime() + 3 * 60 * 60 * 1000).toISOString();
  const ticket = `/c/${encodeURIComponent(reference)}/ticket`;
  const when = row.startsAt ? formatDetailWhen(row.startsAt) : "";
  return {
    reference,
    title: row.title,
    whenLine: row.venue ? `${when} · ${row.venue}` : when,
    poster: posterToneFor(row.title),
    posterLabel: row.title.toUpperCase(),
    qrSvg: "",
    calendarHref: eventIcsHref({ title: row.title, startsAt: starts, endsAt: ends, venue: row.venue }),
    shareUrl: ticket,
    keepHref: ticket,
    backHref: ticket,
    live: true,
    error,
  };
}
