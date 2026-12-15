import { formatCedis, quoteOrder } from "@/lib/fees/quote";

/** Organiser guest row. Name and ticket type only. Never phone, email, or a backup code. */
export type OrganiserGuest = {
  id: string;
  ticketIds: string[];
  name: string;
  tierName: string;
  count: number;
  pricePesewas: number;
  couponCode?: string;
  boughtAt: string;
  payLabel?: string;
  checkedInAt?: string;
  notGoing: boolean;
  tone?: "gold" | "sage" | "sand";
};

export type TierStatus = "ended" | "on_sale" | "hidden";

export type TierView = {
  id: string;
  name: string;
  pricePesewas: number;
  quantity: number;
  admitsCount: number;
  salesOpensAt: string | null;
  salesClosesAt: string | null;
  hideAfterClose: boolean;
  maxPerOrder: number | null;
  /** Preview list copy when the approved frame does not match one clock. */
  listDetail?: string;
  listQuantity?: number;
  formQuantity?: number;
  status?: TierStatus;
};

export type GuestFilter = "going" | "in" | "out";
export type GuestSort = "newest" | "name" | "checked";

export const GUEST_CSV_HEADER = "Name,Ticket type,Checked in";

const ZONE = "Africa/Accra";

const FORBIDDEN_GUEST_KEYS = ["phone", "email", "backup", "buyer_phone", "buyer_email", "public_token", "backup_code"] as const;

export function assertGuestIsSafe(guest: OrganiserGuest): void {
  const keys = Object.keys(guest);
  for (const key of FORBIDDEN_GUEST_KEYS) {
    if (keys.includes(key)) throw new Error(`guest row leaked ${key}`);
  }
}

export function shortTier(name: string): string {
  if (name === "General Admission") return "GA";
  return name;
}

export function tierStatus(tier: TierView, now: Date): TierStatus {
  if (tier.status) return tier.status;
  const opens = tier.salesOpensAt ? new Date(tier.salesOpensAt).getTime() : null;
  const closes = tier.salesClosesAt ? new Date(tier.salesClosesAt).getTime() : null;
  const at = now.getTime();
  if (closes != null && at >= closes) return tier.hideAfterClose ? "hidden" : "ended";
  if (opens != null && at < opens) return "hidden";
  return "on_sale";
}

export function statusLabel(status: TierStatus): string {
  if (status === "ended") return "Ended";
  if (status === "hidden") return "Hidden";
  if (status === "on_sale") return "On sale";
  const never: never = status;
  return never;
}

export function allInParts(tier: TierView): { lead: string; price: string } {
  const quote = quoteOrder([
    { unitPricePesewas: tier.pricePesewas, quantity: 1, admitsCount: Math.max(1, tier.admitsCount) },
  ]);
  const price = quote.free ? "Free" : formatCedis(quote.buyerTotalPesewas);
  return { lead: `Prices are what you get. Buyers see the all-in price: ${shortTier(tier.name)}`, price };
}

export function allInLine(tier: TierView): string {
  const parts = allInParts(tier);
  return `${parts.lead} ${parts.price}.`;
}

function accraParts(iso: string): { weekday: string; day: string; month: string; year: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(new Date(iso));
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { weekday: pick("weekday"), day: pick("day"), month: pick("month"), year: pick("year") };
}

export function formatSalesDay(iso: string): string {
  const { weekday, day, month } = accraParts(iso);
  return `${weekday} ${day} ${month}`;
}

export function formatClock(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: ZONE }).format(new Date(iso));
}

export function formatBought(iso: string): string {
  const { day, month } = accraParts(iso);
  return `${day} ${month}, ${formatClock(iso)}`;
}

export function daysUntil(startsAt: string, now: Date): number {
  const start = accraParts(startsAt);
  const today = accraParts(now.toISOString());
  const startUtc = Date.UTC(Number(start.year), monthIndex(start.month), Number(start.day));
  const todayUtc = Date.UTC(Number(today.year), monthIndex(today.month), Number(today.day));
  return Math.round((startUtc - todayUtc) / 86_400_000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthIndex(month: string): number {
  const index = MONTHS.indexOf(month);
  return index < 0 ? 0 : index;
}

export function eventWhen(startsAt: string, now: Date): string {
  const day = formatSalesDay(startsAt);
  const days = daysUntil(startsAt, now);
  if (days > 1) return `${day} · ${days} days to go`;
  if (days === 1) return `${day} · 1 day to go`;
  if (days === 0) return `${day} · today`;
  return day;
}

export function tierDetail(tier: TierView, now: Date): string {
  if (tier.listDetail) return tier.listDetail;
  const count = tier.listQuantity ?? tier.quantity;
  if (tier.admitsCount > 1) return `${count} crews · ${tier.admitsCount} GA tickets each`;
  const status = tierStatus(tier, now);
  if (tier.salesOpensAt && tier.salesClosesAt && status === "ended") {
    return `${count} · sales ${formatSalesDay(tier.salesOpensAt).slice(4)} – ${formatSalesDay(tier.salesClosesAt).slice(4)}, ${formatClock(tier.salesClosesAt)}`;
  }
  if (tier.salesClosesAt && !tier.salesOpensAt) {
    return `${count} · sales until ${formatSalesDay(tier.salesClosesAt).slice(4)}, ${formatClock(tier.salesClosesAt)}`;
  }
  if (tier.salesOpensAt && status === "hidden") {
    return `${count} · sales open ${formatSalesDay(tier.salesOpensAt).slice(4)}`;
  }
  if (tier.salesOpensAt && tier.salesClosesAt) {
    return `${count} · sales ${formatSalesDay(tier.salesOpensAt).slice(4)} – ${formatSalesDay(tier.salesClosesAt).slice(4)}, ${formatClock(tier.salesClosesAt)}`;
  }
  return String(count);
}

export function cedisField(pesewas: number): string {
  if (pesewas % 100 === 0) return String(pesewas / 100);
  return (pesewas / 100).toFixed(2);
}

export function guestMeta(guest: OrganiserGuest): string {
  const bits = [`${guest.count} × ${shortTier(guest.tierName)}`];
  if (guest.couponCode) bits.push(`coupon ${guest.couponCode}`);
  if (guest.notGoing) bits.push("not going");
  return bits.join(" · ");
}

export function guestMatches(guest: OrganiserGuest, query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  const haystack = [guest.name, guest.tierName, guest.couponCode ?? ""].join(" ").toLowerCase();
  return haystack.includes(text);
}

export function filterGuests(guests: OrganiserGuest[], filter: GuestFilter, frameList: boolean): OrganiserGuest[] {
  if (frameList && filter === "going") return guests;
  if (filter === "in") return guests.filter((guest) => Boolean(guest.checkedInAt) && !guest.notGoing);
  if (filter === "out") return guests.filter((guest) => guest.notGoing);
  if (filter === "going") return guests.filter((guest) => !guest.notGoing);
  const never: never = filter;
  return never;
}

export function sortGuests(guests: OrganiserGuest[], sort: GuestSort): OrganiserGuest[] {
  const copy = [...guests];
  if (sort === "name") {
    copy.sort((a, b) => a.name.localeCompare(b.name, "en"));
    return copy;
  }
  if (sort === "checked") {
    copy.sort((a, b) => Number(Boolean(b.checkedInAt)) - Number(Boolean(a.checkedInAt)));
    return copy;
  }
  if (sort === "newest") {
    copy.sort((a, b) => new Date(b.boughtAt).getTime() - new Date(a.boughtAt).getTime());
    return copy;
  }
  const never: never = sort;
  return never;
}

export function guestCounts(guests: OrganiserGuest[]): { going: number; checkedIn: number; notGoing: number } {
  return {
    going: guests.filter((guest) => !guest.notGoing).length,
    checkedIn: guests.filter((guest) => Boolean(guest.checkedInAt) && !guest.notGoing).length,
    notGoing: guests.filter((guest) => guest.notGoing).length,
  };
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function checkedInCsv(guest: OrganiserGuest): string {
  if (!guest.checkedInAt) return "No";
  return `Yes, ${formatClock(guest.checkedInAt)}`;
}

/** Three columns only: Name, Ticket type, Checked in. */
export function guestCsv(guests: OrganiserGuest[]): string {
  const lines = [GUEST_CSV_HEADER];
  for (const guest of guests) {
    assertGuestIsSafe(guest);
    lines.push([csvCell(guest.name), csvCell(guest.tierName), csvCell(checkedInCsv(guest))].join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

export function parseSalesStamp(day: string, time: string, year: number): string | null {
  const date = day.trim().match(/^[A-Za-z]{3}\s+(\d{1,2})\s+([A-Za-z]{3})$/);
  const clock = time.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!date || !clock) return null;
  const month = monthIndex(date[2] ?? "");
  if (!MONTHS.includes(date[2] ?? "")) return null;
  let hour = Number(clock[1]);
  const minute = Number(clock[2]);
  const mer = (clock[3] ?? "").toUpperCase();
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
  if (mer === "AM") hour = hour === 12 ? 0 : hour;
  else hour = hour === 12 ? 12 : hour + 12;
  const dayNum = Number(date[1]);
  if (dayNum < 1 || dayNum > 31) return null;
  const iso = new Date(Date.UTC(year, month, dayNum, hour, minute, 0)).toISOString();
  return iso;
}

export function capacityOf(tiers: { quantity: number; admitsCount: number }[]): number {
  return tiers.reduce((sum, tier) => sum + tier.quantity * Math.max(1, tier.admitsCount), 0);
}

export const SAMPLE_NOW = new Date("2026-11-28T12:00:00.000Z");

export const SAMPLE_TIERS: TierView[] = [
  {
    id: "early",
    name: "Early Bird",
    pricePesewas: 15000,
    quantity: 50,
    admitsCount: 1,
    salesOpensAt: "2026-11-20T09:00:00.000Z",
    salesClosesAt: "2026-12-06T23:59:00.000Z",
    hideAfterClose: false,
    maxPerOrder: 4,
    listQuantity: 50,
    formQuantity: 100,
    listDetail: "50 · sales 20 Nov – 6 Dec, 11:59 PM",
    status: "ended",
  },
  {
    id: "ga",
    name: "General Admission",
    pricePesewas: 25000,
    quantity: 150,
    admitsCount: 1,
    salesOpensAt: null,
    salesClosesAt: "2026-12-19T18:00:00.000Z",
    hideAfterClose: false,
    maxPerOrder: 10,
    listDetail: "150 · sales until 19 Dec, 6 PM",
    status: "on_sale",
  },
  {
    id: "crew",
    name: "Crew of 4",
    pricePesewas: 90000,
    quantity: 15,
    admitsCount: 4,
    salesOpensAt: null,
    salesClosesAt: null,
    hideAfterClose: false,
    maxPerOrder: 4,
    listDetail: "15 crews · 4 GA tickets each",
    status: "on_sale",
  },
  {
    id: "vip",
    name: "VIP",
    pricePesewas: 60000,
    quantity: 40,
    admitsCount: 1,
    salesOpensAt: "2026-12-01T00:00:00.000Z",
    salesClosesAt: null,
    hideAfterClose: false,
    maxPerOrder: 4,
    listDetail: "40 · sales open 1 Dec",
    status: "hidden",
  },
];

export const SAMPLE_GUESTS: OrganiserGuest[] = [
  {
    id: "g-efua",
    ticketIds: ["t-efua-1", "t-efua-2"],
    name: "Efua Owusu",
    tierName: "General Admission",
    count: 2,
    pricePesewas: 25000,
    boughtAt: "2026-11-28T19:12:00.000Z",
    payLabel: "MoMo",
    notGoing: false,
    tone: "gold",
  },
  {
    id: "g-yaw",
    ticketIds: ["t-yaw"],
    name: "Yaw Boateng",
    tierName: "General Admission",
    count: 1,
    pricePesewas: 25000,
    couponCode: "SUNSET20",
    boughtAt: "2026-11-28T18:40:00.000Z",
    payLabel: "MoMo",
    notGoing: false,
    tone: "sage",
  },
  {
    id: "g-kojo",
    ticketIds: ["t-kojo"],
    name: "Kojo Mensah",
    tierName: "Guest list (free)",
    count: 1,
    pricePesewas: 0,
    boughtAt: "2026-11-28T16:05:00.000Z",
    notGoing: false,
    tone: "sand",
  },
  {
    id: "g-abena",
    ticketIds: ["t-abena"],
    name: "Abena K.",
    tierName: "General Admission",
    count: 1,
    pricePesewas: 25000,
    boughtAt: "2026-11-27T15:10:00.000Z",
    checkedInAt: "2026-11-28T19:42:00.000Z",
    payLabel: "MoMo",
    notGoing: false,
    tone: "sand",
  },
  {
    id: "g-selorm",
    ticketIds: ["t-selorm"],
    name: "Selorm A.",
    tierName: "VIP",
    count: 1,
    pricePesewas: 60000,
    boughtAt: "2026-11-27T12:00:00.000Z",
    payLabel: "MoMo",
    notGoing: false,
    tone: "sand",
  },
  {
    id: "g-fiifi",
    ticketIds: ["t-fiifi"],
    name: "Fiifi Q.",
    tierName: "Guest list (free)",
    count: 1,
    pricePesewas: 0,
    boughtAt: "2026-11-26T11:00:00.000Z",
    notGoing: true,
    tone: "sand",
  },
];

export const SAMPLE_EVENT = {
  title: "Accra Sunset Sessions",
  when: "Sat 19 Dec · 21 days to go",
  sold: 0,
  capacity: 300,
  path: "/e/accra-sunset-sessions",
  organiserName: "Kasa Collective",
};

export function highlightTierId(tiers: TierView[], now: Date): string | null {
  const onSale = tiers.find((tier) => tierStatus(tier, now) === "on_sale");
  return (onSale ?? tiers[0])?.id ?? null;
}
