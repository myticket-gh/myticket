import { featuredQuote, occupying, type FeaturedPlacement, type FeaturedSlotRow, type FeaturedStatus } from "./model";

type MemorySlot = FeaturedSlotRow & { idempotencyKey?: string };

const slots: MemorySlot[] = [];

function receipt(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "FT-";
  for (let i = 0; i < 4; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  if (slots.some((slot) => slot.receiptCode === code)) return receipt();
  return code;
}

function dayUsed(day: string, placement: FeaturedPlacement, city: string, category: string | null, ignore?: string): number {
  return slots.filter((slot) => {
    if (!occupying(slot.status) || slot.id === ignore) return false;
    if (day < slot.startDate || day > slot.endDate) return false;
    if (placement === "all_cities") return slot.placement === "all_cities";
    if (placement === "category_top") {
      return slot.placement === "category_top" && slot.city === city && (slot.category ?? "") === (category ?? "");
    }
    return (slot.placement === "accra_homepage" && slot.city === "accra") || slot.placement === "all_cities";
  }).length;
}

function cityRowUsed(day: string, city: string, ignore?: string): number {
  return slots.filter((slot) => {
    if (!occupying(slot.status) || slot.id === ignore) return false;
    if (day < slot.startDate || day > slot.endDate) return false;
    return slot.placement === "all_cities" || (slot.placement === "accra_homepage" && slot.city === city);
  }).length;
}

function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (cursor <= last) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export function memoryAvailability(
  placement: FeaturedPlacement,
  city: string,
  category: string | null,
  monthStart: string,
  monthEnd: string,
) {
  return eachDay(monthStart, monthEnd).map((day) => {
    let remaining = Math.max(0, 3 - dayUsed(day, placement, city, category));
    if (placement === "all_cities") {
      for (const item of ["accra", "kumasi", "tema", "takoradi"]) {
        remaining = Math.min(remaining, Math.max(0, 3 - cityRowUsed(day, item)));
      }
    }
    return { day, remaining, capacity: 3 };
  });
}

export function memoryCreateBooking(input: {
  eventId: string;
  placement: FeaturedPlacement;
  city: string;
  category: string | null;
  startDate: string;
  endDate: string;
  idempotencyKey: string;
}): { ok: true; slot: FeaturedSlotRow; replay: boolean } | { ok: false; error: string } {
  const existing = slots.find((slot) => slot.idempotencyKey === input.idempotencyKey);
  if (existing) return { ok: true, slot: existing, replay: true };
  const days = eachDay(input.startDate, input.endDate);
  if (days.length < 1) return { ok: false, error: "featured_dates" };
  for (const day of days) {
    const left = memoryAvailability(input.placement, input.city, input.category, day, day)[0]?.remaining ?? 0;
    if (left < 1) return { ok: false, error: "featured_full" };
  }
  const quote = featuredQuote(input.placement, days.length);
  const slot: MemorySlot = {
    id: crypto.randomUUID(),
    eventId: input.eventId,
    placement: input.placement,
    city: input.placement === "accra_homepage" ? "accra" : input.city,
    category: input.category,
    startDate: input.startDate,
    endDate: input.endDate,
    daysCount: days.length,
    dailyRatePesewas: quote.dailyRatePesewas,
    subtotalPesewas: quote.subtotalPesewas,
    paymentFeePesewas: quote.paymentFeePesewas,
    totalPesewas: quote.totalPesewas,
    status: "pending_payment",
    refusalReason: null,
    receiptCode: receipt(),
    paymentMethodLabel: null,
    paystackReference: `ft_${crypto.randomUUID().replace(/-/g, "")}`,
    viewsCount: 0,
    paidAt: null,
    idempotencyKey: input.idempotencyKey,
  };
  slots.push(slot);
  return { ok: true, slot, replay: false };
}

export function memoryMarkPaid(reference: string, amount: number, currency: string) {
  const slot = slots.find((item) => item.paystackReference === reference);
  if (!slot) return { ok: false as const, error: "not_found" };
  if (slot.status !== "pending_payment") return { ok: true as const, result: "duplicate_noop", receiptCode: slot.receiptCode };
  if (currency !== "GHS" || amount !== slot.totalPesewas) return { ok: false as const, error: "amount_mismatch" };
  slot.status = "waiting_review";
  slot.paidAt = new Date().toISOString();
  slot.paymentMethodLabel = "MTN MoMo";
  return { ok: true as const, result: "waiting_review", receiptCode: slot.receiptCode };
}

export function memorySlotsForEvents(eventIds: string[]): FeaturedSlotRow[] {
  return slots.filter((slot) => eventIds.includes(slot.eventId));
}

export function memorySlotByReceipt(code: string): FeaturedSlotRow | null {
  return slots.find((slot) => slot.receiptCode === code) ?? null;
}

export function memorySlotByReference(reference: string): FeaturedSlotRow | null {
  return slots.find((slot) => slot.paystackReference === reference) ?? null;
}

export function memorySetStatus(id: string, status: FeaturedStatus) {
  const slot = slots.find((item) => item.id === id);
  if (slot) slot.status = status;
}
