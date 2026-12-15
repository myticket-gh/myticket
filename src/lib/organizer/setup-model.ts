import { cedisToPesewas } from "@/lib/checkout/phone";
import { formatCedis, quoteOrder } from "@/lib/fees/quote";

export type SetupRole = "owner" | "cohost";
export type CouponKind = "percent" | "fixed";
export type ContactChannel = "email" | "phone";
export type HostRole = "cohost" | "gate";
export type AgeBand = "all" | "16" | "18" | "21";
export type DaySpan = "one" | "several";

export type CouponDraft = {
  kind: CouponKind;
  percent?: number;
  amountPesewas?: number;
};

export type CouponBlock = "coupon_limit" | "coupon_price";

export type RoleCell = "yes" | "no" | string;

export type RoleRow = {
  label: string;
  owner: RoleCell;
  cohost: RoleCell;
  gate: RoleCell;
};

export type ArtistDraft = { name: string; detail: string };
export type DayDraft = { label: string; hours: string };
export type PassDraft = { name: string; cover: string; pricePesewas: number; left: number };

export const SAMPLE_ORGANISER = "Kasa Collective";
export const SAMPLE_COUPON_TIER = { name: "General Admission", pricePesewas: 25000 };
export const SAMPLE_COUPON_CODE = "GUESTLIST";

export const SAMPLE_GUEST = {
  name: "Nana Yeboah",
  channel: "phone" as const,
  contact: "20 111 2233",
};

/** Frame copy for the m11 preview only. Live invites never say they were sent. */
export const SAMPLE_HOSTS = [
  { name: "Kwesi Asante (you)", meta: "Owner · gets payouts", badge: "Owner", tone: "owner" as const },
  { name: "Esi Darko", meta: "esi@kasa.example · shown on page", badge: "Co-host", tone: "cohost" as const },
  { name: "Prince Ofori", meta: "+233 20 000 5512 · invite sent", badge: "Gate scanner", tone: "gate" as const },
];

export const SAMPLE_HOST = {
  channel: "phone" as const,
  contact: "20 000 5512",
  role: "gate" as const,
};

export const SAMPLE_ARTISTS: ArtistDraft[] = [
  { name: "DJ Kwame Boateng", detail: "Headliner · 9:30 PM" },
  { name: "Ama Serwah", detail: "Live set with band · 7:00 PM" },
  { name: "DJ Sly", detail: "Warm-up · 4:00 PM" },
];

export const SAMPLE_NOTES = {
  age: "18" as AgeBand,
  dress: "Smart casual",
  doors: "3:30 PM · last entry 11 PM",
  reentry: false,
  parking: "Limited. Ride-hailing drop-off at the main gate.",
  access: "Lift to the rooftop. Ask the gate team for help.",
};

export const SAMPLE_DAYS: DayDraft[] = [
  { label: "Fri 18 Dec", hours: "4 PM \u2013 1 AM" },
  { label: "Sat 19 Dec", hours: "4 PM \u2013 1 AM" },
  { label: "Sun 20 Dec", hours: "2 PM \u2013 11 PM" },
];

export const SAMPLE_PASSES: PassDraft[] = [
  { name: "Weekend pass", cover: "All 3 days · 200 left", pricePesewas: 50000, left: 200 },
  { name: "Friday pass", cover: "Fri 18 Dec only", pricePesewas: 20000, left: 200 },
  { name: "Saturday pass", cover: "Sat 19 Dec only", pricePesewas: 25000, left: 200 },
  { name: "Sunday pass", cover: "Sun 20 Dec only", pricePesewas: 15000, left: 200 },
];

export const ROLE_ROWS: RoleRow[] = [
  { label: "Edit event details", owner: "yes", cohost: "yes", gate: "no" },
  { label: "See guest list and check in", owner: "yes", cohost: "yes", gate: "Check-in" },
  { label: "Add free guest-list tickets", owner: "yes", cohost: "no", gate: "no" },
  { label: "Coupons", owner: "yes", cohost: "Up to 50%", gate: "no" },
  { label: "Scan tickets", owner: "yes", cohost: "yes", gate: "yes" },
  { label: "Move the date", owner: "yes", cohost: "no", gate: "no" },
  { label: "Cancel the event", owner: "yes", cohost: "no", gate: "no" },
  { label: "Buy Featured", owner: "yes", cohost: "no", gate: "no" },
  { label: "Payouts", owner: "yes", cohost: "no", gate: "no" },
  { label: "Ticket prices", owner: "yes", cohost: "no", gate: "no" },
  { label: "Visibility (public or private link)", owner: "yes", cohost: "no", gate: "no" },
  { label: "WhatsApp sales", owner: "yes", cohost: "no", gate: "no" },
  { label: "Unlock a locked scanner", owner: "yes", cohost: "no", gate: "no" },
];

export const DATE_NOTES = [
  "Each ticket has one QR. The scanner lets it in once per day it covers, so a weekend pass works on all 3 days.",
  "Capacity is counted per day. A weekend pass uses one spot on each day, so it sells out when any of its days is full.",
  "A day runs from its start time to its end time, so 4 PM to 1 AM counts as Friday.",
  "Passes for more than one day have no Wallet backup. Guests show the live ticket each day.",
];

export function buyerPaysPesewas(pricePesewas: number): number {
  return quoteOrder([{ unitPricePesewas: pricePesewas, quantity: 1, admitsCount: 1 }]).buyerTotalPesewas;
}

export function couponBlock(role: SetupRole, draft: CouponDraft, tierPrices: number[]): CouponBlock | null {
  const paid = tierPrices.filter((price) => price > 0);
  const max = paid.length > 0 ? Math.max(...paid) : 0;
  const min = paid.length > 0 ? Math.min(...paid) : 0;
  if (draft.kind === "percent") {
    const percent = draft.percent ?? 0;
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) return "coupon_price";
    if (role !== "owner" && percent > 50) return "coupon_limit";
    return null;
  }
  const amount = draft.amountPesewas ?? 0;
  if (!Number.isInteger(amount) || amount < 1) return "coupon_price";
  if (max === 0 || amount > max) return "coupon_price";
  if (role !== "owner" && amount * 2 > min) return "coupon_limit";
  return null;
}

export function couponCard(pricePesewas: number, kind: CouponKind, raw: string): { struck: string; next: string; free: boolean } {
  const struck = formatCedis(buyerPaysPesewas(pricePesewas));
  if (kind === "percent") {
    const percent = Number(raw);
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) return { struck, next: struck, free: false };
    const quote = quoteOrder([{ unitPricePesewas: pricePesewas, quantity: 1, admitsCount: 1, discountBps: percent * 100 }]);
    return { struck, next: quote.free ? "Free" : formatCedis(quote.buyerTotalPesewas), free: quote.free };
  }
  const pesewas = cedisToPesewas(raw);
  if (pesewas == null || pesewas < 1 || pesewas > pricePesewas) return { struck, next: struck, free: false };
  const quote = quoteOrder([{ unitPricePesewas: pricePesewas, quantity: 1, admitsCount: 1, discountPesewas: pesewas }]);
  return { struck, next: quote.free ? "Free" : formatCedis(quote.buyerTotalPesewas), free: quote.free };
}

export function clip(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function parseArtists(form: FormData): ArtistDraft[] | null {
  const names = form.getAll("artistName").map((value) => String(value));
  const details = form.getAll("artistDetail").map((value) => String(value));
  if (names.length > 24) return null;
  const rows: ArtistDraft[] = [];
  for (let index = 0; index < names.length; index += 1) {
    const name = clip(names[index] ?? "", 80);
    if (!name) continue;
    rows.push({ name, detail: clip(details[index] ?? "", 120) });
  }
  return rows;
}

export function parseDays(form: FormData): DayDraft[] | null {
  const labels = form.getAll("dayLabel").map((value) => String(value));
  const hours = form.getAll("dayHours").map((value) => String(value));
  const rows: DayDraft[] = [];
  for (let index = 0; index < labels.length; index += 1) {
    const label = clip(labels[index] ?? "", 40);
    if (!label) continue;
    rows.push({ label, hours: clip(hours[index] ?? "", 40) });
  }
  if (rows.length > 7) return null;
  return rows;
}

export function parsePasses(form: FormData): PassDraft[] | null {
  const names = form.getAll("passName").map((value) => String(value));
  const covers = form.getAll("passCover").map((value) => String(value));
  const prices = form.getAll("passPrice").map((value) => String(value));
  const lefts = form.getAll("passLeft").map((value) => String(value));
  if (names.length > 12) return null;
  const rows: PassDraft[] = [];
  for (let index = 0; index < names.length; index += 1) {
    const name = clip(names[index] ?? "", 40);
    if (!name) continue;
    const price = cedisToPesewas(prices[index] ?? "");
    const left = Number(lefts[index] ?? "");
    if (price == null || !Number.isInteger(left) || left < 0 || left > 100000) return null;
    rows.push({ name, cover: clip(covers[index] ?? "", 80), pricePesewas: price, left });
  }
  return rows;
}

export function parseAge(value: string): AgeBand | null {
  if (value === "all" || value === "16" || value === "18" || value === "21") return value;
  return null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function contactOk(channel: ContactChannel, contact: string): boolean {
  if (channel === "email") return EMAIL.test(contact) && contact.length <= 120;
  return contact.trim().length >= 3 && contact.length <= 40;
}
