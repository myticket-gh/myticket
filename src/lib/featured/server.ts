import { isLocalPreview } from "@/lib/checkout/memory";
import { readPaystackSecret } from "@/lib/env/myticket";
import { loadOrganiser } from "@/lib/organizer/actions";
import { allowedPaystackUrl, assertPaystackTestSecret, initializeTestTransaction, verifyTransaction } from "@/lib/payments/paystack";
import { asSqlRpcOptional } from "@/lib/supabase/sql-rpc-null";
import { createClient } from "@/lib/supabase/server";

import {
  SAMPLE_SLOTS,
  featuredQuote,
  type DayAvailability,
  type FeaturedPlacement,
  type FeaturedSlotRow,
  type FeaturedStatus,
} from "./model";
import { markFeaturedPaidFromVerify } from "./paid";
import {
  memoryAvailability,
  memoryCreateBooking,
  memoryMarkPaid,
  memorySlotByReceipt,
  memorySlotByReference,
  memorySlotsForEvents,
} from "./store";

function asPlacement(value: string): FeaturedPlacement | null {
  if (value === "accra_homepage" || value === "discover") return "accra_homepage";
  if (value === "category_top" || value === "category") return "category_top";
  if (value === "all_cities") return value;
  return null;
}

function asStatus(value: string): FeaturedStatus {
  if (value === "review") return "waiting_review";
  if (value === "approved") return "scheduled";
  return value as FeaturedStatus;
}

function mapRow(row: Record<string, unknown>): FeaturedSlotRow | null {
  const placement = asPlacement(String(row.placement ?? ""));
  if (!placement) return null;
  const refusal =
    typeof row.refusal_reason === "string"
      ? row.refusal_reason
      : typeof row.review_reason === "string"
        ? row.review_reason
        : null;
  return {
    id: String(row.id),
    eventId: String(row.event_id),
    placement,
    city: String(row.city ?? "accra"),
    category: typeof row.category === "string" ? row.category : null,
    startDate: String(row.start_date ?? row.starts_on ?? ""),
    endDate: String(row.end_date ?? row.ends_on ?? row.start_date ?? row.starts_on ?? ""),
    daysCount: Number(row.days_count ?? row.days ?? 1),
    dailyRatePesewas: Number(row.daily_rate_pesewas ?? 0),
    subtotalPesewas: Number(row.subtotal_pesewas ?? row.price_pesewas ?? 0),
    paymentFeePesewas: Number(row.payment_fee_pesewas ?? 0),
    totalPesewas: Number(row.total_pesewas ?? row.paid_pesewas ?? 0),
    status: asStatus(String(row.status ?? "")),
    refusalReason: refusal,
    receiptCode: String(row.receipt_code ?? ""),
    paymentMethodLabel: typeof row.payment_method_label === "string" ? row.payment_method_label : null,
    paystackReference: typeof row.paystack_reference === "string" ? row.paystack_reference : null,
    viewsCount: Number(row.views_count ?? 0),
    paidAt: typeof row.paid_at === "string" ? row.paid_at : null,
  };
}

export async function loadFeaturedSlots(): Promise<FeaturedSlotRow[]> {
  const data = await loadOrganiser();
  if (!data.signedIn) return [];
  if (isLocalPreview()) {
    const live = memorySlotsForEvents(data.events.map((event) => event.id));
    if (live.length > 0) return live;
    const eventId = data.events[0]?.id ?? "e-highlife";
    return SAMPLE_SLOTS.map((slot) => ({ ...slot, eventId }));
  }
  try {
    const supabase = await createClient();
    const ids = data.events.map((event) => event.id);
    if (ids.length === 0) return [];
    const { data: rows } = await supabase.from("featured_slots").select("*").in("event_id", ids).order("start_date", { ascending: false });
    return (rows ?? []).flatMap((row) => {
      const mapped = mapRow(row as Record<string, unknown>);
      return mapped ? [mapped] : [];
    });
  } catch {
    return [];
  }
}

export async function loadFeaturedReceipt(code: string): Promise<FeaturedSlotRow | null> {
  if (isLocalPreview()) {
    const live = memorySlotByReceipt(code);
    if (live) return live;
    const sample = SAMPLE_SLOTS.find((slot) => slot.receiptCode === code);
    return sample ? { ...sample, eventId: "e-highlife" } : null;
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("featured_slots").select("*").eq("receipt_code", code).maybeSingle();
    return data ? mapRow(data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function loadAvailability(input: {
  placement: FeaturedPlacement;
  city: string;
  category: string | null;
  monthStart: string;
  monthEnd: string;
}): Promise<DayAvailability[]> {
  if (isLocalPreview()) {
    return memoryAvailability(input.placement, input.city, input.category, input.monthStart, input.monthEnd);
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("featured_day_availability", {
      p_placement: input.placement,
      p_city: input.city ?? "",
      p_category: asSqlRpcOptional(input.category ?? null),
      p_month_start: input.monthStart,
      p_month_end: input.monthEnd,
    });
    if (error || !Array.isArray(data)) return [];
    return data.map((row: { day: string; remaining: number; capacity: number }) => ({
      day: row.day,
      remaining: row.remaining,
      capacity: row.capacity,
    }));
  } catch {
    return [];
  }
}

export async function startFeaturedPayment(input: {
  eventId: string;
  placement: FeaturedPlacement;
  city: string;
  category: string | null;
  startDate: string;
  endDate: string;
  idempotencyKey: string;
  callbackUrl: string;
  email?: string;
}): Promise<
  | { ok: true; receiptCode: string; authorizationUrl?: string; localStub?: boolean }
  | { ok: false; error: string }
> {
  const days = Math.round((Date.parse(`${input.endDate}T00:00:00Z`) - Date.parse(`${input.startDate}T00:00:00Z`)) / 86_400_000) + 1;
  if (!Number.isFinite(days) || days < 1) return { ok: false, error: "featured_dates" };
  const quote = featuredQuote(input.placement, days);

  if (isLocalPreview()) {
    const created = memoryCreateBooking(input);
    if (!created.ok) return created;
    const paystack = readPaystackSecret();
    if (paystack.state !== "set") {
      memoryMarkPaid(created.slot.paystackReference ?? "", created.slot.totalPesewas, "GHS");
      const paid = memorySlotByReceipt(created.slot.receiptCode);
      return { ok: true, receiptCode: paid?.receiptCode ?? created.slot.receiptCode, localStub: true };
    }
    try {
      const secret = assertPaystackTestSecret(paystack.value);
      const charged = await initializeTestTransaction(
        {
          email: input.email?.trim() || "featured-test@example.test",
          amountPesewas: quote.totalPesewas,
          reference: created.slot.paystackReference ?? "",
          callbackUrl: input.callbackUrl,
        },
        secret,
      );
      if (!charged.ok || !allowedPaystackUrl(charged.authorizationUrl)) return { ok: false, error: "paystack_missing" };
      return { ok: true, receiptCode: created.slot.receiptCode, authorizationUrl: charged.authorizationUrl };
    } catch {
      return { ok: false, error: "paystack_missing" };
    }
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_featured_booking", {
      p_event_id: input.eventId,
      p_placement: input.placement,
      p_city: input.city ?? "",
      p_category: asSqlRpcOptional(input.category ?? null),
      p_start: input.startDate,
      p_end: input.endDate,
      p_idempotency_key: input.idempotencyKey,
    });
    const row = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    if (error || row.ok !== true) return { ok: false, error: String(row.error ?? "needs_fix") };
    const reference = String(row.paystack_reference ?? "");
    const receiptCode = String(row.receipt_code ?? "");
    const amount = Number(row.total_pesewas ?? quote.totalPesewas);
    const paystack = readPaystackSecret();
    if (paystack.state !== "set") return { ok: false, error: "config_missing" };
    const secret = assertPaystackTestSecret(paystack.value);
    const charged = await initializeTestTransaction(
      {
        email: input.email?.trim() || "featured-test@example.test",
        amountPesewas: amount,
        reference,
        callbackUrl: input.callbackUrl,
      },
      secret,
    );
    if (!charged.ok) return { ok: false, error: "paystack_missing" };
    return { ok: true, receiptCode, authorizationUrl: charged.authorizationUrl };
  } catch {
    return { ok: false, error: "needs_fix" };
  }
}

export async function verifyFeaturedPayment(reference: string) {
  const paystack = readPaystackSecret();
  if (paystack.state !== "set") {
    if (isLocalPreview()) {
      const slot = memorySlotByReference(reference);
      if (!slot) return null;
      return memoryMarkPaid(reference, slot.totalPesewas, "GHS");
    }
    return null;
  }
  try {
    const verified = await verifyTransaction(reference, paystack.value);
    if (!verified.ok) return { ok: false as const, error: "unverified" };
    return markFeaturedPaidFromVerify(verified.reference, verified.amountPesewas, verified.currency);
  } catch {
    return null;
  }
}
