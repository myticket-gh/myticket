import { formatCedis, quoteOrder } from "@/lib/fees/quote";
import type { Appearance } from "@/lib/ui/appearance";

export const ACCOUNT_FRAMES = ["a5", "a8", "es2", "a9", "nm1", "ap1", "a10", "a11", "bo1", "fb1"] as const;

export type AccountFrameId = (typeof ACCOUNT_FRAMES)[number];

export function isAccountFrame(id: string): id is AccountFrameId {
  return (ACCOUNT_FRAMES as readonly string[]).includes(id);
}

export type PosterMark = "sunset" | "kumasi" | "beach" | "jam";

export type SavedCard = {
  id: string;
  slug: string;
  href: string;
  title: string;
  dateLabel: string;
  place: string;
  priceLabel: string | null;
  soldOut: boolean;
  poster: { kind: "mark"; mark: PosterMark } | { kind: "image"; src: string; alt: string };
};

export type SettingsPerson = {
  name: string;
  email: string;
  phone: string;
  organiser: boolean;
  appearance: Appearance;
  /** Preview locks the drawn "now Light". Live uses the device. */
  systemNow: "Light" | "Dark" | "device";
  emailReminders: boolean;
  whatsappReminders: boolean;
  dailySalesEmail: boolean;
  blockedCount: number;
  googleConnected: boolean;
  passkeyName: string | null;
  passkeyOn: boolean;
  whatsappMasked: string;
  passwordLabel: string | null;
};

export type MenuModel = {
  name: string;
  email: string;
  phone: string;
  upcomingLabel: string | null;
  savedCount: string | null;
};

export type BlockedRow = {
  id: string;
  name: string;
  initial: string;
  detail: string;
};

export function isAccountFrameId(id: string): id is AccountFrameId {
  return isAccountFrame(id);
}

export function cleanDisplayName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return null;
  return name;
}

export function nameInitial(name: string): string {
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : "?";
}

export function savedWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("weekday")} ${part("day")} ${part("month")}`.replace(/\./g, "").toUpperCase();
}

export function blockedWhen(iso: string, source: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return source === "report" ? "Blocked from a report" : "Blocked";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    day: "numeric",
    month: "short",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  const when = `${part("day")} ${part("month")}`.replace(/\./g, "");
  if (source === "report") return `Blocked ${when} from a report`;
  return `Blocked ${when}`;
}

export function maskWhatsapp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("233") && digits.length >= 12) {
    return `+233 ${digits.slice(3, 5)} ••• ${digits.slice(-4)}`;
  }
  if (digits.length >= 8) return `••• ${digits.slice(-4)}`;
  return phone.trim();
}

export function placeLine(venue: string, city: string): string {
  const left = venue.trim();
  const right = city.trim();
  if (left && right) return `${left} · ${right}`;
  return left || right;
}

export function cedisLabel(pesewas: number): string {
  return formatCedis(pesewas).replace("\u00a0", " ");
}

export function allInPesewas(pricePesewas: number, admitsCount: number): number {
  if (pricePesewas <= 0) return 0;
  return quoteOrder([
    { unitPricePesewas: pricePesewas, quantity: 1, admitsCount: Math.max(admitsCount, 1) },
  ]).buyerTotalPesewas;
}

export type SavedRow = {
  event_id?: string;
  slug?: string;
  title?: string;
  poster_url?: string | null;
  starts_at?: string | null;
  venue?: string;
  city?: string;
  price_pesewas?: number | null;
  sold_out?: boolean;
};

export function savedCardFromRow(row: SavedRow): SavedCard | null {
  const id = row.event_id ?? "";
  const title = row.title ?? "";
  if (!id || !title) return null;
  const slug = row.slug ?? id;
  const soldOut = row.sold_out === true;
  const price = typeof row.price_pesewas === "number" ? row.price_pesewas : null;
  return {
    id,
    slug,
    href: `/e/${encodeURIComponent(slug)}`,
    title,
    dateLabel: row.starts_at ? savedWhen(row.starts_at) : "",
    place: placeLine(row.venue ?? "", row.city ?? ""),
    priceLabel: soldOut || price == null ? null : cedisLabel(price),
    soldOut,
    poster: row.poster_url
      ? { kind: "image", src: row.poster_url, alt: "" }
      : { kind: "mark", mark: "sunset" },
  };
}
