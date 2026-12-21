import { formatCedis, quoteOrder } from "@/lib/fees/quote";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

/** All-in buyer price for one ticket. Free stays free. */
export function allInPesewas(sellerPesewas: number): number {
  if (sellerPesewas <= 0) return 0;
  return quoteOrder([{ unitPricePesewas: sellerPesewas, quantity: 1, admitsCount: 1 }]).buyerTotalPesewas;
}

export function discoverPriceLabel(pesewas: number, fromPrice = false): string {
  if (pesewas <= 0) return "Free";
  const money = formatCedis(pesewas);
  return fromPrice ? `From ${money}` : money;
}

function stamp(iso: string): { weekday: number; day: number; month: number; hour: number; minute: number } {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    weekday: "short",
    day: "numeric",
    month: "numeric",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const weekdayName = read("weekday").slice(0, 3).toUpperCase();
  const weekday = DAYS.indexOf(weekdayName as (typeof DAYS)[number]);
  return {
    weekday: weekday < 0 ? date.getUTCDay() : weekday,
    day: Number(read("day")),
    month: Number(read("month")),
    hour: Number(read("hour")),
    minute: Number(read("minute")),
  };
}

function clock(hour: number, minute: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  if (minute === 0) return `${hour12} ${suffix}`;
  return `${hour12}:${minute.toString().padStart(2, "0")} ${suffix}`;
}

/** Frame-style when label, for example `SAT 19 DEC · 4 PM`. */
export function discoverWhenLabel(iso: string): string {
  const value = stamp(iso);
  const month = MONTHS[value.month - 1] ?? "";
  const day = DAYS[value.weekday] ?? "";
  return `${day} ${value.day} ${month} · ${clock(value.hour, value.minute)}`;
}

export function dayKey(iso: string): string {
  const value = stamp(iso);
  const month = value.month.toString().padStart(2, "0");
  const day = value.day.toString().padStart(2, "0");
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Accra", year: "numeric" }).format(new Date(iso));
  return `${year}-${month}-${day}`;
}
