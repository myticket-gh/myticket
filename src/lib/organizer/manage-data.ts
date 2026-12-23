import { notFound, redirect } from "next/navigation";

import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { createClient } from "@/lib/supabase/server";

import { loadOrganiser, type OrganiserEvent } from "./actions";

export const INSTRUCTIONS_MAX = 500;

/** s10f draws these pack totals. D-170 charges a different total; the frame wins on this screen. */
export const FRAME_PACK_LINE =
  "Packs: 50 for GH¢ 25.50, 100 for GH¢ 50.99, 150 for GH¢ 76.49, 250 for GH¢ 127.49. The payment fee is included.";

const SKIP_WORDS = new Set(["the", "a", "an", "and", "at", "of", "for", "accra", "kumasi", "tema", "takoradi", "event", "night"]);

export type MemberRole = "owner" | "cohost";

export type ManagedEvent = {
  event: OrganiserEvent;
  organiserName: string;
  role: MemberRole;
  local: boolean;
  fixedQr: boolean;
  walletBackup: boolean;
  whatsappSales: boolean;
  whatsappCode: string;
  shareCode: string;
  venue: string;
  instructions: string;
  holdersOnly: boolean;
  ticketsSold: number;
};

export type PromoterRow = {
  id: string;
  name: string;
  code: string;
  note: string;
  opens: number;
  tickets: number;
  salesPesewas: number;
};

export type FreeUsage = {
  used: number;
  allowance: number;
  today: number;
  left: number;
  runningOut: boolean;
};

type LocalRow = {
  venue?: string;
  instructions?: string;
  holdersOnly?: boolean;
  fixedQr?: boolean;
  walletBackup?: boolean;
  whatsappSales?: boolean;
  whatsappCode?: string;
  shareCode?: string;
  promoters?: PromoterRow[];
};

const localRows = new Map<string, LocalRow>();

function localRow(eventId: string): LocalRow {
  const row = localRows.get(eventId) ?? {};
  localRows.set(eventId, row);
  return row;
}

export function normalizeCode(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);
}

export function suggestEventCode(title: string, startsAt: string): string {
  const words = title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !SKIP_WORDS.has(word));
  const word = (words[0] ?? "event").slice(0, 10);
  const parsed = startsAt ? new Date(startsAt) : null;
  const day = parsed && !Number.isNaN(parsed.getTime()) ? parsed.getUTCDate() : 0;
  const suffix = day >= 1 && day <= 31 ? String(day) : "";
  const code = `${word}${suffix}`.replace(/[^a-z0-9]/g, "").slice(0, 16);
  return code.length >= 4 ? code : `${code}tix`.slice(0, 16);
}

export function freeRunningOut(used: number, allowance: number): boolean {
  if (allowance <= 0 || used <= 0) return false;
  const left = allowance - used;
  return left > 0 && left <= 10;
}

export function buyerPreview(instructions: string): string {
  const clean = instructions.replace(/\s+/g, " ").trim();
  if (clean.length <= 88) return clean;
  return `${clean.slice(0, 86).trimEnd()}…`;
}

export async function loadManaged(eventId: string): Promise<ManagedEvent | null> {
  const data = await loadOrganiser();
  if (!data.signedIn) return null;
  const event = data.events.find((item) => item.id === eventId);
  if (!event) return null;
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  const suggestion = suggestEventCode(event.title, event.startsAt);
  if (isLocalPreview()) {
    const row = localRow(eventId);
    const sales = memoryStore().sales(eventId);
    return {
      event,
      organiserName,
      role: "owner",
      local: true,
      fixedQr: row.fixedQr ?? false,
      walletBackup: row.walletBackup ?? true,
      whatsappSales: row.whatsappSales ?? true,
      whatsappCode: row.whatsappCode || suggestion,
      shareCode: row.shareCode || suggestion,
      venue: row.venue ?? event.venue,
      instructions: row.instructions ?? "",
      holdersOnly: row.holdersOnly ?? false,
      ticketsSold: sales.ticketsSold,
    };
  }
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("id").limit(1).maybeSingle();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  let role: MemberRole = "cohost";
  if (profile?.id && organizerId) {
    const { data: member } = await supabase
      .from("organizer_members")
      .select("role")
      .eq("organizer_id", organizerId)
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (member?.role === "owner") role = "owner";
  }
  const { data: settings } = await supabase
    .from("events")
    .select("fixed_qr, wallet_backup_qr, whatsapp_sales, whatsapp_code, share_code, venue_name")
    .eq("id", eventId)
    .maybeSingle();
  const { data: getting } = await supabase
    .from("event_getting_in")
    .select("instructions, holders_only")
    .eq("event_id", eventId)
    .maybeSingle();
  const { data: sales } = await supabase.rpc("event_sales", { p_event_id: eventId });
  const sold = sales && typeof sales === "object" && "tickets_sold" in sales ? Number(sales.tickets_sold) : 0;
  return {
    event,
    organiserName,
    role,
    local: false,
    fixedQr: Boolean(settings?.fixed_qr),
    walletBackup: settings?.wallet_backup_qr !== false,
    whatsappSales: settings?.whatsapp_sales !== false,
    whatsappCode: settings?.whatsapp_code || suggestion,
    shareCode: settings?.share_code || suggestion,
    venue: settings?.venue_name ?? event.venue,
    instructions: getting?.instructions ?? "",
    holdersOnly: Boolean(getting?.holders_only),
    ticketsSold: Number.isFinite(sold) ? sold : 0,
  };
}

export async function openManaged(eventId: string): Promise<ManagedEvent> {
  const managed = await loadManaged(eventId);
  if (managed) return managed;
  const data = await loadOrganiser();
  if (!data.signedIn) redirect(`/auth/sign-in?returnTo=/organizer/events/${eventId}`);
  notFound();
}

export async function loadPromoters(eventId: string): Promise<PromoterRow[]> {
  if (isLocalPreview()) return localRow(eventId).promoters ?? [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("promoter_links")
    .select("id, name, code, note, opens_count, tickets_count, sales_pesewas")
    .eq("event_id", eventId)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return data.flatMap((row) => {
    if (!row.code || !row.name) return [];
    return [
      {
        id: row.id,
        name: row.name,
        code: row.code,
        note: row.note ?? "",
        opens: row.opens_count ?? 0,
        tickets: row.tickets_count ?? 0,
        salesPesewas: Number(row.sales_pesewas ?? 0),
      },
    ];
  });
}

export async function loadFreeUsage(eventId: string): Promise<FreeUsage | null> {
  if (isLocalPreview()) {
    const sales = memoryStore().sales(eventId);
    const used = sales.ticketsSold;
    const allowance = 100;
    return { used, allowance, today: 0, left: allowance - used, runningOut: freeRunningOut(used, allowance) };
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("event_free_usage", { p_event_id: eventId });
    if (error || !data || typeof data !== "object") return null;
    const row = data as { ok?: boolean; used?: number; allowance?: number; today?: number };
    if (!row.ok) return null;
    const used = Number(row.used ?? 0);
    const allowance = Number(row.allowance ?? 100);
    const today = Number(row.today ?? 0);
    return { used, allowance, today, left: allowance - used, runningOut: freeRunningOut(used, allowance) };
  } catch {
    return null;
  }
}

export async function loadHostCount(organizerId: string | undefined): Promise<number> {
  if (!organizerId || isLocalPreview()) return 1;
  const supabase = await createClient();
  const { count } = await supabase
    .from("organizer_members")
    .select("profile_id", { count: "exact", head: true })
    .eq("organizer_id", organizerId);
  return count ?? 1;
}

export function saveGettingInLocal(eventId: string, venue: string, instructions: string, holdersOnly: boolean): void {
  const row = localRow(eventId);
  row.venue = venue.slice(0, 120);
  row.instructions = instructions.slice(0, INSTRUCTIONS_MAX);
  row.holdersOnly = holdersOnly;
}

export function saveTicketQrLocal(eventId: string, fixedQr: boolean, walletBackup: boolean, ticketsSold: number): "saved" | "qr_locked" {
  if (fixedQr && ticketsSold > 0) return "qr_locked";
  const row = localRow(eventId);
  row.fixedQr = fixedQr;
  row.walletBackup = walletBackup;
  return "saved";
}

export function saveWhatsappLocal(eventId: string, sales: boolean, code: string): "saved" | "needs_code" {
  const clean = normalizeCode(code).slice(0, 16);
  if (clean.length < 4) return "needs_code";
  const row = localRow(eventId);
  row.whatsappSales = sales;
  row.whatsappCode = clean;
  return "saved";
}

export function savePromoterLocal(eventId: string, name: string, code: string, note: string): "saved" | "link_invalid" {
  const cleanName = name.trim().slice(0, 80);
  const cleanCode = normalizeCode(code).slice(0, 24);
  if (!cleanName || !cleanCode) return "link_invalid";
  const row = localRow(eventId);
  const promoters = row.promoters ?? [];
  if (promoters.some((item) => item.code === cleanCode)) return "link_invalid";
  promoters.push({
    id: `local-${cleanCode}`,
    name: cleanName,
    code: cleanCode,
    note: note.trim().slice(0, 160),
    opens: 0,
    tickets: 0,
    salesPesewas: 0,
  });
  row.promoters = promoters;
  return "saved";
}

export async function ensureShareCode(eventId: string, suggestion: string): Promise<string> {
  const clean = normalizeCode(suggestion).slice(0, 16);
  if (clean.length < 4) return suggestion;
  if (isLocalPreview()) {
    const row = localRow(eventId);
    if (!row.shareCode) row.shareCode = clean;
    return row.shareCode;
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("events").select("share_code").eq("id", eventId).maybeSingle();
    if (data?.share_code) return data.share_code;
    const { error } = await supabase.from("events").update({ share_code: clean }).eq("id", eventId).is("share_code", null);
    if (!error) return clean;
  } catch {
    return clean;
  }
  return clean;
}

export type PayoutHoldView = {
  networkLabel: string;
  newMasked: string;
  oldMasked: string;
  changedLabel: string;
  pendingPesewas: number;
  email: string;
  accountName: string;
};

export async function loadPayoutAccount(): Promise<{
  network: string;
  accountNumber: string;
  accountName: string;
  label: string;
} | null> {
  if (isLocalPreview()) {
    return {
      network: "mtn",
      accountNumber: "0240000142",
      accountName: "Kwesi Asante",
      label: "MTN MoMo 024 ••• 0142 · KWESI ASANTE",
    };
  }
  const data = await loadOrganiser();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  if (!organizerId) return null;
  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("payout_accounts")
    .select("network, account_number, account_name, last_changed_at")
    .eq("organizer_id", organizerId)
    .order("last_changed_at", { ascending: false })
    .limit(1);
  const account = accounts?.[0];
  if (!account?.account_number || !account.account_name) return null;
  return {
    network: account.network ?? "mtn",
    accountNumber: account.account_number,
    accountName: account.account_name,
    label: payoutAccountLabel(account.network ?? "mtn", account.account_number, account.account_name),
  };
}

export function payoutAccountLabel(network: string, accountNumber: string, accountName: string): string {
  const digits = accountNumber.replace(/\D/g, "");
  const head = digits.startsWith("233") ? `0${digits.slice(3, 5)}` : digits.slice(0, 3);
  const tail = digits.slice(-4);
  const net = network === "telecel" ? "Telecel Cash" : network === "at" ? "AT Money" : "MTN MoMo";
  return `${net} ${head} ••• ${tail} · ${accountName.toUpperCase()}`;
}

export async function loadPayoutHold(pendingPesewas: number): Promise<PayoutHoldView | null> {
  if (isLocalPreview()) return null;
  const data = await loadOrganiser();
  if (!("organizerId" in data) || !data.organizerId) return null;
  const role = await memberRole(data.organizerId);
  if (role !== "owner") return null;
  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("payout_accounts")
    .select("network, account_number, account_name, last_changed_at")
    .eq("organizer_id", data.organizerId)
    .order("last_changed_at", { ascending: false })
    .limit(1);
  const account = accounts?.[0];
  if (!account?.last_changed_at || !account.account_number || !account.account_name) return null;
  const changed = new Date(account.last_changed_at);
  if (Number.isNaN(changed.getTime())) return null;
  const age = Date.now() - changed.getTime();
  if (age < 0 || age > 24 * 60 * 60 * 1000) return null;
  const { data: user } = await supabase.auth.getUser();
  return {
    networkLabel: account.network === "telecel" ? "Telecel Cash" : account.network === "at" ? "AT Money" : "MTN MoMo",
    newMasked: maskMiddle(account.account_number),
    oldMasked: "",
    changedLabel: changed.toLocaleString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Africa/Accra",
    }),
    pendingPesewas,
    email: user.user?.email ?? "",
    accountName: account.account_name,
  };
}

async function memberRole(organizerId: string): Promise<MemberRole> {
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("id").limit(1).maybeSingle();
  if (!profile?.id) return "cohost";
  const { data: member } = await supabase
    .from("organizer_members")
    .select("role")
    .eq("organizer_id", organizerId)
    .eq("profile_id", profile.id)
    .maybeSingle();
  return member?.role === "owner" ? "owner" : "cohost";
}

function maskMiddle(accountNumber: string): string {
  const digits = accountNumber.replace(/\D/g, "");
  const head = digits.startsWith("233") ? `0${digits.slice(3, 5)}` : digits.slice(0, 3);
  return `${head} ••• ${digits.slice(-4)}`;
}

export async function memberIsOwner(): Promise<boolean> {
  if (isLocalPreview()) return true;
  const data = await loadOrganiser();
  if (!("organizerId" in data) || !data.organizerId) return false;
  return (await memberRole(data.organizerId)) === "owner";
}
