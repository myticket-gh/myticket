import { isLocalPreview, memoryStore, type MemoryEvent } from "@/lib/checkout/memory";
import { cedisToPesewas } from "@/lib/checkout/phone";
import { createClient } from "@/lib/supabase/server";

import {
  capacityOf,
  eventWhen,
  parseSalesStamp,
  SAMPLE_GUESTS,
  type OrganiserGuest,
  type TierView,
} from "./frame-model";

type Extra = {
  id: string;
  salesOpensAt: string | null;
  salesClosesAt: string | null;
  hideAfterClose: boolean;
  maxPerOrder: number | null;
};

type Edit = { id: string; checkedInAt?: string; notGoing: boolean };

type Bag = { extras: Extra[]; edits: Edit[] };

const globalBag = globalThis as typeof globalThis & { __myticketOrganiserFrames?: Bag };

function bag(): Bag {
  if (!globalBag.__myticketOrganiserFrames) globalBag.__myticketOrganiserFrames = { extras: [], edits: [] };
  return globalBag.__myticketOrganiserFrames;
}

function extraFor(id: string): Extra {
  return (
    bag().extras.find((item) => item.id === id) ?? {
      id,
      salesOpensAt: null,
      salesClosesAt: null,
      hideAfterClose: false,
      maxPerOrder: null,
    }
  );
}

function viewFromMemory(event: MemoryEvent): TierView[] {
  return event.tiers.map((tier) => {
    const extra = extraFor(tier.id);
    return {
      id: tier.id,
      name: tier.name,
      pricePesewas: tier.pricePesewas,
      quantity: tier.quantity,
      admitsCount: tier.admitsCount,
      salesOpensAt: extra.salesOpensAt,
      salesClosesAt: extra.salesClosesAt,
      hideAfterClose: extra.hideAfterClose,
      maxPerOrder: extra.maxPerOrder,
    };
  });
}

export async function loadTierViews(eventId: string): Promise<{ tiers: TierView[]; periodsStored: boolean }> {
  if (isLocalPreview()) {
    const event = memoryStore().findEvent(eventId);
    return { tiers: event ? viewFromMemory(event) : [], periodsStored: true };
  }
  try {
    const supabase = await createClient();
    const full = await supabase
      .from("ticket_tiers")
      .select("id, name, price_pesewas, quantity, admits_count, sales_opens_at, sales_closes_at, hide_after_close, max_per_order, sort_order")
      .eq("event_id", eventId)
      .order("sort_order");
    if (!full.error && full.data) {
      return {
        periodsStored: true,
        tiers: full.data.map((tier) => ({
          id: tier.id as string,
          name: tier.name as string,
          pricePesewas: tier.price_pesewas as number,
          quantity: tier.quantity as number,
          admitsCount: tier.admits_count as number,
          salesOpensAt: (tier.sales_opens_at as string | null) ?? null,
          salesClosesAt: (tier.sales_closes_at as string | null) ?? null,
          hideAfterClose: Boolean(tier.hide_after_close),
          maxPerOrder: (tier.max_per_order as number | null) ?? null,
        })),
      };
    }
    const basic = await supabase
      .from("ticket_tiers")
      .select("id, name, price_pesewas, quantity, admits_count")
      .eq("event_id", eventId);
    return {
      periodsStored: false,
      tiers: (basic.data ?? []).map((tier) => ({
        id: tier.id as string,
        name: tier.name as string,
        pricePesewas: tier.price_pesewas as number,
        quantity: tier.quantity as number,
        admitsCount: tier.admits_count as number,
        salesOpensAt: null,
        salesClosesAt: null,
        hideAfterClose: false,
        maxPerOrder: null,
      })),
    };
  } catch {
    return { tiers: [], periodsStored: false };
  }
}

type GuestRecord = {
  ticket_id: string;
  holder_name: string | null;
  tier_name: string | null;
  price_pesewas: number | null;
  admits_count: number | null;
  coupon_code: string | null;
  bought_at: string | null;
  channel: string | null;
  checked_in_at: string | null;
  not_going_at: string | null;
};

function payLabel(channel: string | null, price: number): string | undefined {
  if (price <= 0) return undefined;
  if (channel === "momo") return "MoMo";
  if (channel === "card") return "Card";
  return undefined;
}

function groupRows(rows: GuestRecord[]): OrganiserGuest[] {
  const groups = new Map<string, OrganiserGuest>();
  for (const row of rows) {
    const name = (row.holder_name ?? "").trim();
    if (!name) continue;
    const price = row.price_pesewas ?? 0;
    const bought = row.bought_at ?? new Date(0).toISOString();
    const key = [name, row.tier_name ?? "", row.coupon_code ?? "", bought.slice(0, 16), row.not_going_at ? "out" : "go"].join("|");
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      existing.ticketIds.push(row.ticket_id);
      if (row.checked_in_at && (!existing.checkedInAt || row.checked_in_at > existing.checkedInAt)) existing.checkedInAt = row.checked_in_at;
      continue;
    }
    groups.set(key, {
      id: row.ticket_id,
      ticketIds: [row.ticket_id],
      name,
      tierName: row.tier_name ?? "Ticket",
      count: 1,
      pricePesewas: price,
      couponCode: row.coupon_code ?? undefined,
      boughtAt: bought,
      payLabel: payLabel(row.channel, price),
      checkedInAt: row.checked_in_at ?? undefined,
      notGoing: Boolean(row.not_going_at),
    });
  }
  return [...groups.values()];
}

function applyEdit(guest: OrganiserGuest): OrganiserGuest {
  const edit = bag().edits.find((item) => item.id === guest.id);
  if (!edit) return guest;
  return { ...guest, checkedInAt: edit.checkedInAt ?? guest.checkedInAt, notGoing: edit.notGoing || guest.notGoing };
}

function localGuests(eventId: string): OrganiserGuest[] {
  const store = memoryStore();
  const fixtures = eventId === "e-highlife" ? SAMPLE_GUESTS.map((guest) => ({ ...guest, ticketIds: [...guest.ticketIds] })) : [];
  const fromOrders = store.orders
    .filter((order) => order.eventId === eventId && (order.status === "paid" || order.status === "not_going"))
    .map((order) => {
      const tier = store.findEvent(eventId)?.tiers.find((item) => item.id === order.tierId);
      const guest: OrganiserGuest = {
        id: order.id,
        ticketIds: [order.id],
        name: order.name?.trim() || "Guest",
        tierName: tier?.name ?? "Ticket",
        count: order.quantity,
        pricePesewas: order.unitPrice,
        couponCode: order.coupon,
        boughtAt: new Date(order.createdAt).toISOString(),
        payLabel: payLabel("momo", order.unitPrice),
        notGoing: order.status === "not_going",
      };
      return guest;
    });
  return [...fixtures, ...fromOrders].map(applyEdit);
}

export async function loadGuestBoard(eventId: string, query: string): Promise<{ guests: OrganiserGuest[]; gap: string | null }> {
  if (isLocalPreview()) {
    const text = query.trim().toLowerCase();
    const guests = localGuests(eventId).filter((guest) => {
      if (!text) return true;
      return [guest.name, guest.tierName, guest.couponCode ?? ""].join(" ").toLowerCase().includes(text);
    });
    return { guests, gap: null };
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("organiser_guest_list", { p_event_id: eventId, p_query: query });
    if (error) return { guests: [], gap: "The guest list is not available until the database update is applied." };
    return { guests: groupRows((data ?? []) as GuestRecord[]), gap: null };
  } catch {
    return { guests: [], gap: "The guest list is not available until the database update is applied." };
  }
}

export function saveTierLocal(input: {
  eventId: string;
  tierId: string;
  name: string;
  pricePesewas: number;
  quantity: number;
  salesOpensAt: string | null;
  salesClosesAt: string | null;
  hideAfterClose: boolean;
  maxPerOrder: number | null;
}): { ok: true } | { ok: false; error: string } {
  const event = memoryStore().findEvent(input.eventId);
  if (!event || event.organizerId !== memoryStore().organiser.id) return { ok: false, error: "forbidden" };
  if (!input.name || input.name.length > 60 || input.pricePesewas < 0 || input.quantity < 1) return { ok: false, error: "needs_fix" };
  let id = input.tierId;
  if (id) {
    const tier = event.tiers.find((item) => item.id === id);
    if (!tier) return { ok: false, error: "not_found" };
    tier.name = input.name;
    tier.pricePesewas = input.pricePesewas;
    tier.quantity = input.quantity;
  } else {
    id = crypto.randomUUID();
    event.tiers.push({
      id,
      name: input.name,
      pricePesewas: input.pricePesewas,
      admitsCount: 1,
      quantity: input.quantity,
      remaining: input.quantity,
    });
  }
  const next: Extra = {
    id,
    salesOpensAt: input.salesOpensAt,
    salesClosesAt: input.salesClosesAt,
    hideAfterClose: input.hideAfterClose,
    maxPerOrder: input.maxPerOrder,
  };
  const index = bag().extras.findIndex((item) => item.id === id);
  if (index >= 0) bag().extras[index] = next;
  else bag().extras.push(next);
  return { ok: true };
}

export function checkInLocal(eventId: string, guestId: string): { ok: true } | { ok: false; error: string } {
  const guest = localGuests(eventId).find((item) => item.id === guestId);
  if (!guest || guest.notGoing) return { ok: false, error: "not_found" };
  const edits = bag().edits;
  const current = edits.find((item) => item.id === guestId);
  const checkedInAt = new Date().toISOString();
  if (current) current.checkedInAt = checkedInAt;
  else edits.push({ id: guestId, checkedInAt, notGoing: false });
  return { ok: true };
}

export function notGoingLocal(eventId: string, guestId: string): { ok: true } | { ok: false; error: string } {
  const store = memoryStore();
  const guest = localGuests(eventId).find((item) => item.id === guestId);
  if (!guest) return { ok: false, error: "not_found" };
  if (guest.pricePesewas > 0) return { ok: false, error: "not_going_paid" };
  const order = store.orders.find((item) => item.id === guestId && item.eventId === eventId);
  if (order && order.unitPrice === 0 && order.status === "paid") order.status = "not_going";
  const edits = bag().edits;
  const current = edits.find((item) => item.id === guestId);
  if (current) current.notGoing = true;
  else edits.push({ id: guestId, notGoing: true });
  return { ok: true };
}

export function tierInput(form: FormData, year: number): {
  name: string;
  pricePesewas: number;
  quantity: number;
  salesOpensAt: string | null;
  salesClosesAt: string | null;
  hideAfterClose: boolean;
  maxPerOrder: number | null;
} | null {
  const name = String(form.get("name") ?? "").trim();
  const price = cedisToPesewas(String(form.get("price") ?? "").replace(/^GH¢\s*/i, ""));
  const quantity = Number(String(form.get("quantity") ?? ""));
  if (!name || price == null || !Number.isInteger(quantity) || quantity < 1 || quantity > 100_000) return null;
  const opensDay = String(form.get("opensDay") ?? "").trim();
  const opensTime = String(form.get("opensTime") ?? "").trim();
  const closesDay = String(form.get("closesDay") ?? "").trim();
  const closesTime = String(form.get("closesTime") ?? "").trim();
  let salesOpensAt: string | null = null;
  let salesClosesAt: string | null = null;
  if (opensDay || opensTime) {
    if (!opensDay || !opensTime) return null;
    salesOpensAt = parseSalesStamp(opensDay, opensTime, year);
    if (!salesOpensAt) return null;
  }
  if (closesDay || closesTime) {
    if (!closesDay || !closesTime) return null;
    salesClosesAt = parseSalesStamp(closesDay, closesTime, year);
    if (!salesClosesAt) return null;
  }
  const maxRaw = String(form.get("maxPerOrder") ?? "").trim();
  let maxPerOrder: number | null = null;
  if (maxRaw) {
    const parsed = Number(maxRaw);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) return null;
    maxPerOrder = parsed;
  }
  return {
    name,
    pricePesewas: price,
    quantity,
    salesOpensAt,
    salesClosesAt,
    hideAfterClose: form.get("hideAfterClose") === "on",
    maxPerOrder,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ticketIdsFromForm(form: FormData): string[] {
  return String(form.get("ticketIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => UUID.test(id));
}

export function eventCapacity(tiers: { quantity: number; admitsCount: number }[]): number {
  return capacityOf(tiers);
}

export function eventWhenLabel(startsAt: string, now = new Date()): string {
  return eventWhen(startsAt, now);
}
