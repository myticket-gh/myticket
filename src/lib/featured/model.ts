/** Featured placements, fees, and preview sample data for screen group 065. */

export const FEATURED_FRAMES = [
  "fe1",
  "fe1-dt",
  "fe2",
  "fe2-dt",
  "p1",
  "p1-dt",
  "fe3",
  "fe3-dt",
  "fe4",
  "fe4-dt",
] as const;

export type FeaturedFrameId = (typeof FEATURED_FRAMES)[number];

export type FeaturedPlacement = "accra_homepage" | "category_top" | "all_cities";

export type FeaturedStatus =
  | "pending_payment"
  | "waiting_review"
  | "scheduled"
  | "active"
  | "ended"
  | "refused"
  | "refunded";

export const FEATURED_CITIES = ["accra", "kumasi", "tema", "takoradi"] as const;

export const DAILY_RATE_PESEWAS: Record<FeaturedPlacement, number> = {
  accra_homepage: 10_000,
  category_top: 4_000,
  all_cities: 25_000,
};

export const PLACEMENT_LABEL: Record<FeaturedPlacement, string> = {
  accra_homepage: "Accra homepage",
  category_top: "Top of a category",
  all_cities: "All 4 cities",
};

export function isFeaturedFrame(id: string): id is FeaturedFrameId {
  return (FEATURED_FRAMES as readonly string[]).includes(id);
}

export function featuredPreviewId(id: string): FeaturedFrameId | null {
  return isFeaturedFrame(id) ? id : null;
}

export function previewBaseId(id: string): "fe1" | "fe2" | "p1" | "fe3" | "fe4" | null {
  const base = id.endsWith("-dt") ? id.slice(0, -3) : id;
  if (base === "fe1" || base === "fe2" || base === "p1" || base === "fe3" || base === "fe4") return base;
  return null;
}

function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

/** Same 1.95% gross-up as tickets: total = price / 0.9805, in whole pesewas (D-81). */
export function featuredGrossUp(subtotalPesewas: number): number {
  if (!Number.isSafeInteger(subtotalPesewas) || subtotalPesewas < 0) {
    throw new Error("subtotal must be a whole number of pesewas");
  }
  if (subtotalPesewas === 0) return 0;
  return Number(roundHalfUpDiv(BigInt(subtotalPesewas) * 10_000n, 9_805n));
}

export function featuredQuote(placement: FeaturedPlacement, days: number) {
  if (!Number.isSafeInteger(days) || days < 1) throw new Error("days must be a positive whole number");
  const dailyRatePesewas = DAILY_RATE_PESEWAS[placement];
  const subtotalPesewas = dailyRatePesewas * days;
  const totalPesewas = featuredGrossUp(subtotalPesewas);
  return {
    placement,
    days,
    dailyRatePesewas,
    subtotalPesewas,
    paymentFeePesewas: totalPesewas - subtotalPesewas,
    totalPesewas,
  };
}

export function formatFeaturedCedis(pesewas: number): string {
  const sign = pesewas < 0 ? "-" : "";
  const abs = Math.abs(pesewas);
  const cedis = Math.floor(abs / 100);
  const rest = (abs % 100).toString().padStart(2, "0");
  const grouped = cedis.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}GH₵ ${grouped}.${rest}`;
}

export type DayAvailability = {
  day: string;
  remaining: number;
  capacity: number;
};

export type FeaturedSlotRow = {
  id: string;
  eventId: string;
  placement: FeaturedPlacement;
  city: string;
  category: string | null;
  startDate: string;
  endDate: string;
  daysCount: number;
  dailyRatePesewas: number;
  subtotalPesewas: number;
  paymentFeePesewas: number;
  totalPesewas: number;
  status: FeaturedStatus;
  refusalReason: string | null;
  receiptCode: string;
  paymentMethodLabel: string | null;
  paystackReference: string | null;
  viewsCount: number;
  paidAt: string | null;
};

export const SAMPLE_EVENT = {
  title: "Accra Sunset Sessions",
  when: "Sat 19 Dec",
  whenLong: "Sat 19 Dec · Accra · On sale",
  dateLine: "SAT 19 DEC · 4 PM",
  venue: "Skybar 25",
  organiser: "Kasa Collective",
  city: "Accra",
  category: "Music",
  eventDay: "2026-12-19",
};

export const SAMPLE_RECEIPT = {
  receiptCode: "FT-2Q8M",
  placement: "accra_homepage" as FeaturedPlacement,
  dates: "Sat 12 – Fri 18 Dec · 7 days",
  paidWith: "MTN MoMo •• 5512",
  quote: featuredQuote("accra_homepage", 7),
};

/** December 2026 availability drawn on p1. */
export const SAMPLE_DECEMBER_2026: Record<number, { remaining: number; full?: boolean; event?: boolean; dim?: boolean }> = {
  1: { remaining: 3 },
  2: { remaining: 3 },
  3: { remaining: 3 },
  4: { remaining: 3 },
  5: { remaining: 0, full: true },
  6: { remaining: 0, full: true },
  7: { remaining: 3 },
  8: { remaining: 3 },
  9: { remaining: 3 },
  10: { remaining: 3 },
  11: { remaining: 1 },
  12: { remaining: 3 },
  13: { remaining: 2 },
  14: { remaining: 3 },
  15: { remaining: 3 },
  16: { remaining: 3 },
  17: { remaining: 3 },
  18: { remaining: 3 },
  19: { remaining: 1, event: true },
  20: { remaining: 3, dim: true },
  21: { remaining: 3, dim: true },
  22: { remaining: 3, dim: true },
  23: { remaining: 3, dim: true },
  24: { remaining: 3, dim: true },
  25: { remaining: 3, dim: true },
  26: { remaining: 3, dim: true },
  27: { remaining: 3, dim: true },
  28: { remaining: 3, dim: true },
  29: { remaining: 3, dim: true },
  30: { remaining: 3, dim: true },
  31: { remaining: 3, dim: true },
};

export const SAMPLE_SLOTS: FeaturedSlotRow[] = [
  {
    id: "slot-active",
    eventId: "preview",
    placement: "accra_homepage",
    city: "accra",
    category: null,
    startDate: "2026-12-12",
    endDate: "2026-12-18",
    daysCount: 7,
    dailyRatePesewas: 10000,
    subtotalPesewas: 70000,
    paymentFeePesewas: 1392,
    totalPesewas: 71392,
    status: "active",
    refusalReason: null,
    receiptCode: "FT-2Q8M",
    paymentMethodLabel: "MTN MoMo •• 5512",
    paystackReference: "ft_preview",
    viewsCount: 1240,
    paidAt: "2026-12-10T10:00:00.000Z",
  },
  {
    id: "slot-scheduled",
    eventId: "preview",
    placement: "category_top",
    city: "accra",
    category: "Music",
    startDate: "2026-12-19",
    endDate: "2026-12-19",
    daysCount: 1,
    dailyRatePesewas: 4000,
    subtotalPesewas: 4000,
    paymentFeePesewas: 80,
    totalPesewas: 4080,
    status: "scheduled",
    refusalReason: null,
    receiptCode: "FT-SCHD",
    paymentMethodLabel: "MTN MoMo •• 5512",
    paystackReference: "ft_sched",
    viewsCount: 0,
    paidAt: "2026-12-11T10:00:00.000Z",
  },
  {
    id: "slot-wait",
    eventId: "preview",
    placement: "all_cities",
    city: "accra",
    category: null,
    startDate: "2026-12-18",
    endDate: "2026-12-19",
    daysCount: 2,
    dailyRatePesewas: 25000,
    subtotalPesewas: 50000,
    paymentFeePesewas: 995,
    totalPesewas: 50995,
    status: "waiting_review",
    refusalReason: null,
    receiptCode: "FT-WAIT",
    paymentMethodLabel: "MTN MoMo •• 5512",
    paystackReference: "ft_wait",
    viewsCount: 0,
    paidAt: "2026-12-12T10:00:00.000Z",
  },
  {
    id: "slot-ended",
    eventId: "preview",
    placement: "accra_homepage",
    city: "accra",
    category: null,
    startDate: "2026-12-05",
    endDate: "2026-12-06",
    daysCount: 2,
    dailyRatePesewas: 10000,
    subtotalPesewas: 20000,
    paymentFeePesewas: 398,
    totalPesewas: 20398,
    status: "ended",
    refusalReason: null,
    receiptCode: "FT-ENDD",
    paymentMethodLabel: "MTN MoMo •• 5512",
    paystackReference: "ft_end",
    viewsCount: 2010,
    paidAt: "2026-12-01T10:00:00.000Z",
  },
  {
    id: "slot-refused",
    eventId: "preview",
    placement: "category_top",
    city: "accra",
    category: "Music",
    startDate: "2026-12-08",
    endDate: "2026-12-08",
    daysCount: 1,
    dailyRatePesewas: 4000,
    subtotalPesewas: 4000,
    paymentFeePesewas: 80,
    totalPesewas: 4080,
    status: "refused",
    refusalReason: "Poster had a phone number on it · GH₵ 40.00 refunded, Payment fee not refunded",
    receiptCode: "FT-NOPE",
    paymentMethodLabel: "MTN MoMo •• 5512",
    paystackReference: "ft_nope",
    viewsCount: 0,
    paidAt: "2026-12-02T10:00:00.000Z",
  },
];

export function addDays(isoDate: string, days: number): string {
  const cursor = new Date(`${isoDate}T00:00:00Z`);
  cursor.setUTCDate(cursor.getUTCDate() + days);
  return cursor.toISOString().slice(0, 10);
}

export function featuredDatesLabel(startDate: string, endDate: string, daysCount: number): string {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  const fmt = (value: Date) =>
    value.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  if (startDate === endDate) return `${fmt(start)} · ${daysCount} day`;
  return `${fmt(start)} – ${fmt(end)} · ${daysCount} days`;
}

export function slotTitle(slot: Pick<FeaturedSlotRow, "placement" | "category" | "city">): string {
  if (slot.placement === "category_top") {
    const category = slot.category?.trim() || "Music";
    const city = slot.city ? slot.city[0]!.toUpperCase() + slot.city.slice(1) : "Accra";
    return `${category} in ${city}`;
  }
  return PLACEMENT_LABEL[slot.placement];
}

export function occupying(status: FeaturedStatus): boolean {
  return (
    status === "pending_payment" ||
    status === "waiting_review" ||
    status === "scheduled" ||
    status === "active"
  );
}
