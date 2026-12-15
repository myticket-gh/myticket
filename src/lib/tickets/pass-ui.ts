import { secondsLeft, timeWindow } from "@/lib/tickets/codec";

/** One cached pass the header can point at. Example fixtures are not a ticket. */
export type CachedPassRef = {
  reference: string;
  tickets: number;
  token: string | null;
};

const ACCRA = "Africa/Accra";

export function givenName(name: string | undefined): string {
  const trimmed = name?.trim() ?? "";
  if (!trimmed) return "";
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

export function ticketCountLabel(count: number): string {
  return count === 1 ? "1 ticket" : `${count} tickets`;
}

export function ticketPositionLabel(index: number, total: number): string {
  return `Ticket ${index + 1} of ${total}`;
}

/** Header target: the one cached ticket, or /find when there are several or none. */
export function ticketHrefFromEntries(entries: CachedPassRef[]): string {
  const real = entries.filter((entry) => entry.reference !== "example" && entry.tickets > 0);
  const total = real.reduce((sum, entry) => sum + entry.tickets, 0);
  if (total === 1 && real.length === 1 && real[0]?.token) return `/pass/${real[0].token}`;
  return "/find";
}

export function qrWindow(nowMs: number, offsetMs: number): number {
  return timeWindow(nowMs, offsetMs);
}

export function qrSecondsLeft(nowMs: number, offsetMs: number): number {
  return secondsLeft(nowMs, offsetMs);
}

/** Frame copy beside the ring. Reduced motion replaces the ring with the longer sentence. */
export function countdownCopy(seconds: number, reduced: boolean): string {
  if (reduced) return `Refreshes in ${seconds} s`;
  return `New code in ${seconds}s`;
}

type WhenParts = { weekday: string; day: string; month: string; hour: string; minute: string; dayPeriod: string };

function accraParts(iso: string): WhenParts | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ACCRA,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: pick("weekday"),
    day: pick("day"),
    month: pick("month"),
    hour: pick("hour"),
    minute: pick("minute"),
    dayPeriod: pick("dayPeriod").toUpperCase(),
  };
}

function clock(parts: WhenParts): string {
  const minute = parts.minute === "00" ? "" : `:${parts.minute}`;
  return `${parts.hour}${minute} ${parts.dayPeriod}`;
}

/** "Sat 19 Dec, 4 PM" in Ghana. */
export function ghanaWhen(iso: string | null | undefined): string {
  if (!iso) return "";
  const parts = accraParts(iso);
  if (!parts) return "";
  return `${parts.weekday} ${parts.day} ${parts.month}, ${clock(parts)}`;
}

/** "Sat 19 Dec · 4 PM" in Ghana. */
export function ghanaWhenShort(iso: string | null | undefined): string {
  if (!iso) return "";
  const parts = accraParts(iso);
  if (!parts) return "";
  return `${parts.weekday} ${parts.day} ${parts.month} · ${clock(parts)}`;
}

function accraDayNumber(iso: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone: ACCRA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const [year, month, day] = key.split("-").map((part) => Number(part));
  if (!year || !month || !day) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export type MultiDay = { days: number; dayIndex: number };

/** A pass whose start and end fall on different Ghana dates. Day index is 1-based. */
export function multiDaySpan(startsAt: string | null, endsAt: string | null, now = Date.now()): MultiDay | null {
  if (!startsAt || !endsAt) return null;
  const start = accraDayNumber(startsAt);
  const end = accraDayNumber(endsAt);
  if (start == null || end == null || end <= start) return null;
  const days = end - start + 1;
  const today = accraDayNumber(new Date(now).toISOString());
  const raw = today == null ? 1 : today - start + 1;
  const dayIndex = Math.min(days, Math.max(1, raw));
  return { days, dayIndex };
}

export function multiDayLabel(startsAt: string | null, span: MultiDay): string {
  const short = ghanaWhenShort(startsAt);
  const date = short.split(" · ")[0] || short;
  return `${date} · day ${span.dayIndex} of ${span.days}`;
}

export function eventHasEnded(endsAt: string | null | undefined, now = Date.now()): boolean {
  if (!endsAt) return false;
  const end = new Date(endsAt).getTime();
  return Number.isFinite(end) && end < now;
}

export type WalletPlatform = "ios" | "android" | "desktop";

export function walletPlatform(userAgent: string, wide: boolean): WalletPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  if (wide) return "desktop";
  return "desktop";
}

export function walletButtonLabel(platform: WalletPlatform): string {
  if (platform === "ios") return "Add to Apple Wallet";
  if (platform === "android") return "Add to Google Wallet";
  return "Send the Wallet pass to my phone";
}

/** Apple's route is unsigned. Only a real Google save link can be offered, and not on a multi-day pass. */
export function liveWallet(
  platform: WalletPlatform,
  googleWalletUrl: string | null,
  multiDay: boolean,
): { label: string; href: string } | null {
  if (multiDay || platform === "ios" || !googleWalletUrl) return null;
  return { label: walletButtonLabel(platform), href: googleWalletUrl };
}
