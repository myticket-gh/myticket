import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { cedisToPesewas } from "@/lib/checkout/phone";
import { isLocalPreview, memoryStore, type MemoryEvent } from "@/lib/checkout/memory";
import { PACK_FACE_PESEWAS, quotePack } from "@/lib/checkout/packs";
import { recordLocalPackTest, startPackPurchase } from "@/lib/checkout/server";
import { STAND_IN_POSTER } from "@/lib/events/load";
import { ConfigMissingError, readPaystackSecret } from "@/lib/env/myticket";
import { createTestRecipient } from "@/lib/payments/paystack";
import { checkInLocal, notGoingLocal, saveTierLocal, ticketIdsFromForm, tierInput } from "@/lib/organizer/live-frames";
import { couponBlock } from "@/lib/organizer/setup-model";
import { adoptDraftDates, saveSetupLocal, saveSetupRemote } from "@/lib/organizer/setup-save";
import {
  loadManaged,
  normalizeCode,
  saveGettingInLocal,
  savePromoterLocal,
  saveTicketQrLocal,
  saveWhatsappLocal,
} from "@/lib/organizer/manage-data";
import { asSqlRpcOptional } from "@/lib/supabase/sql-rpc-null";
import { getAuthenticatedUser } from "@/lib/supabase/auth-user";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { cityCookieName, normaliseCity, organiserDisplayName } from "@/lib/organizer/display-name";

export type OrganiserEvent = {
  id: string;
  slug: string;
  title: string;
  status: string;
  visibility: "public" | "private";
  venue: string;
  startsAt: string;
  endsAt: string;
  isExample: boolean;
  privateKey?: string;
  posterUrl?: string | null;
  tiers: { id: string; name: string; pricePesewas: number; quantity: number; admitsCount: number }[];
};

const POSTER = STAND_IN_POSTER;

const NOTICES: Record<string, string> = {
  "needs_payout": "Paid events need Get paid before they can go live. Free events can publish now.",
  needs_tier: "Add at least one ticket type before publishing this event.",
  "needs_fix": "The account name doesn't match the organiser name, so nothing was sent to Paystack.",
  organiser_setup_failed: "We couldn't set up your organiser account, so the event was not saved. Please try again.",
  tier_removed: "Ticket type removed.",
  tier_keep_one: "Keep at least one ticket type.",
  tier_has_sales: "This ticket type already has sales, so it can't be removed.",
  pending: "Saved as pending. Paid events stay unpublished until a Paystack test recipient is verified.",
  verified: "Test recipient saved. You can publish paid events.",
  "poster-stub": "Poster checked. File storage isn't configured, so a stand-in poster is shown instead.",
  "poster-type": "Use a JPG, PNG, or WebP poster under 5 MB.",
  "poster-store": "The poster could not be saved. Try again.",
  "photo-type": "Use a JPG, PNG, or WebP profile photo under 5 MB.",
  "photo-store": "The profile photo could not be saved. Try again.",
  saved: "Saved.",
  draft_dates: "Nothing was saved. The event must end after it starts. Check the dates and times.",
  draft_details: "Nothing was saved. Enter an event name, a valid ticket price, and at least one ticket.",
  draft_tier_missing: "Nothing was saved. This ticket type is no longer available. Reopen the event and try again.",
  draft_tier_failed: "Some event details were saved, but the ticket type was not. Check the ticket details and save again.",
  draft_save_failed: "Nothing was saved. Please try again.",
  draft_only: "Only drafts can be edited here. Use the date-change option to move a published event.",
  checked_in: "Checked in.",
  not_going_saved: "Marked as not going. The spot is free for the waitlist.",
  not_going_paid: "Paid tickets aren't refunded for a change of mind. The buyer can transfer theirs.",
  tier_unavailable: "This ticket type was not saved. The database update is not applied.",
  checkin_unavailable: "Check-in was not saved. The database update is not applied.",
  published: "The event is live.",
  pack: "Test pack saved on this computer. No Paystack key was set, so no money moved.",
  "pack-paid": "Paystack confirmed the pack. The tickets are added.",
  "pack-pending": "Paystack test payment started. The tickets are added when Paystack confirms it.",
  "pack-mismatch": "The amount did not match, so the tickets were not added. The payment is being refunded.",
  paystack_missing: "Buying a pack needs the Paystack test key. Nothing was saved.",
  config_missing: "Payments are not configured yet. Nothing was saved.",
  owner_only: "Only the event owner can change WhatsApp sales.",
  needs_code: "The event code needs 4 to 16 letters or numbers.",
  qr_locked: "The QR mode locks once tickets go on sale.",
  link_invalid: "That promoter link was not saved. Use a new code of letters and numbers.",
  settings_unavailable: "Those settings were not saved. The database update is not applied.",
  coupon_limit: "Co-hosts can make coupons up to 50% off.",
  coupon_price: "A discount can't be more than the ticket price.",
  guest_recorded: "The guest was recorded. No ticket was issued and nothing was sent.",
  host_recorded: "The host was recorded. No link or code was sent.",
  owner_only_guest: "Only the event owner can add a guest-list ticket.",
  owner_only_host: "Only the event owner can add a host.",
  owner_only_dates: "Only the event owner can change the days and passes.",
  setup_unavailable: "That was not saved. The database update is not applied.",
  dates_need_event: "Save the event first, then add the days and passes.",
  day_limit: "An event can have up to 7 days.",
};

export const FREE_PACKS = [50, 100, 150, 250].map((size) => {
  const quote = quotePack(size);
  if (!quote) throw new Error("pack size");
  return {
    size,
    facePesewas: PACK_FACE_PESEWAS[size],
    bookingFeePesewas: quote.bookingFeePesewas,
    paymentFeePesewas: quote.paymentFeePesewas,
    pricePesewas: quote.buyerTotalPesewas,
  };
});

export class TransientAuthError extends Error {
  constructor(message = "Could not verify your session right now. Please try again.") {
    super(message);
    this.name = "TransientAuthError";
  }
}

export class PublishValidationError extends Error {
  readonly eventId: string;
  readonly code: string;

  constructor(eventId: string, code: string, message: string) {
    super(message);
    this.name = "PublishValidationError";
    this.eventId = eventId;
    this.code = code;
  }
}

export function hasValidTicketTier(
  tiers: readonly { name?: string | null; quantity?: number | null }[],
): boolean {
  return tiers.some(
    (tier) =>
      typeof tier.name === "string" &&
      tier.name.trim().length > 0 &&
      typeof tier.quantity === "number" &&
      Number.isFinite(tier.quantity) &&
      tier.quantity > 0,
  );
}

export function noticeText(code: string | undefined): string | null {
  if (!code) return null;
  return NOTICES[code] ?? null;
}

const POSTER_MAX_BYTES = 5_000_000;
const POSTER_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

type PosterMime = keyof typeof POSTER_TYPES;

export type PosterInspection =
  | { ok: true; bytes: Uint8Array; mime: PosterMime; ext: (typeof POSTER_TYPES)[PosterMime] }
  | { ok: false; reason: "empty" | "type" | "size" };

function sniffPosterMime(bytes: Uint8Array): PosterMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function safeStorageSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function postersBucketName(): string {
  const configured = process.env.MYTICKET_POSTERS_BUCKET?.trim() ?? "";
  if (/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(configured)) return configured;
  return "event-posters";
}

export function posterStoragePath(organizerId: string, eventId: string, ext: string): string {
  const organizer = safeStorageSegment(organizerId);
  const event = safeStorageSegment(eventId);
  const suffix = ext === "png" || ext === "webp" || ext === "jpg" ? ext : "jpg";
  if (!organizer || !event) {
    throw new Error("poster_path");
  }
  return `${organizer}/${event}/${crypto.randomUUID()}.${suffix}`;
}

export async function inspectPosterUpload(value: FormDataEntryValue | null): Promise<PosterInspection> {
  if (!(value instanceof File) || value.size === 0) return { ok: false, reason: "empty" };
  if (value.size > POSTER_MAX_BYTES) return { ok: false, reason: "size" };
  const bytes = new Uint8Array(await value.arrayBuffer());
  if (bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (bytes.byteLength > POSTER_MAX_BYTES) return { ok: false, reason: "size" };
  const sniffed = sniffPosterMime(bytes);
  if (!sniffed) return { ok: false, reason: "type" };
  const declared = value.type.trim().toLowerCase();
  const normalized = declared === "image/jpg" ? "image/jpeg" : declared;
  if (normalized && normalized !== sniffed) return { ok: false, reason: "type" };
  return { ok: true, bytes, mime: sniffed, ext: POSTER_TYPES[sniffed] };
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${base || "event"}-${crypto.randomUUID().slice(0, 8)}`;
}

function fromMemory(event: MemoryEvent): OrganiserEvent {
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    status: event.status,
    visibility: event.visibility,
    venue: event.venue,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    isExample: event.isExample,
    privateKey: event.privateKey,
    posterUrl: event.posterUrl,
    tiers: event.tiers.map((tier) => ({
      id: tier.id,
      name: tier.name,
      pricePesewas: tier.pricePesewas,
      quantity: tier.quantity,
      admitsCount: tier.admitsCount,
    })),
  };
}

export async function loadOrganiser() {
  if (isLocalPreview()) {
    const store = memoryStore();
    return {
      signedIn: true,
      local: true,
      name: store.organiser.name,
      payoutReady: store.organiser.payoutReady,
      logoUrl: null as string | null,
      recipientStatus: store.recipient?.status ?? null,
      organizerId: store.organiser.id,
      events: store.listMine().map(fromMemory),
    };
  }
  try {
    const supabase = await createClient();
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return { signedIn: false as const, local: false, events: [] as OrganiserEvent[] };
    const { data: orgs } = await supabase.from("organizers").select("id, display_name, payout_ready, logo_url").limit(1);
    const org = orgs?.[0];
    if (!org) {
      const { data: profile } = await supabase.from("profiles").select("display_name").eq("user_id", user.user.id).maybeSingle();
      const name = organiserDisplayName({
        profileName: profile?.display_name ?? null,
        email: user.user.email ?? null,
      });
      return { signedIn: true as const, local: false, name, payoutReady: false, recipientStatus: null, logoUrl: null as string | null, events: [] as OrganiserEvent[] };
    }
    const { data: events } = await supabase
      .from("events")
      .select("id, slug, title, status, visibility, venue_name, starts_at, ends_at, is_example, private_key, poster_url, ticket_tiers(id, name, price_pesewas, quantity, admits_count)")
      .eq("organizer_id", org.id);
    const mapped: OrganiserEvent[] = (events ?? []).map((event) => ({
      id: event.id,
      slug: event.slug,
      title: event.title,
      status: event.status,
      visibility: event.visibility === "private" ? "private" : "public",
      venue: event.venue_name ?? "",
      startsAt: event.starts_at ?? "",
      endsAt: event.ends_at ?? "",
      isExample: Boolean(event.is_example),
      privateKey: event.private_key ?? undefined,
      posterUrl: event.poster_url ?? null,
      tiers: (event.ticket_tiers ?? []).map((tier: { id: string; name: string; price_pesewas: number; quantity: number; admits_count: number }) => ({
        id: tier.id,
        name: tier.name,
        pricePesewas: tier.price_pesewas,
        quantity: tier.quantity,
        admitsCount: tier.admits_count,
      })),
    }));
    return {
      signedIn: true as const,
      local: false,
      name: org.display_name as string,
      payoutReady: Boolean(org.payout_ready),
      logoUrl: (org as { logo_url?: string | null }).logo_url ?? null,
      recipientStatus: null,
      events: mapped,
      organizerId: org.id as string,
    };
  } catch {
    return { signedIn: false as const, local: false, events: [] as OrganiserEvent[] };
  }
}

export async function loadCoupons(eventId: string) {
  if (isLocalPreview()) {
    return memoryStore()
      .listCoupons(eventId)
      .map((coupon) => ({
        code: coupon.code,
        kind: coupon.kind,
        active: coupon.active,
        uses: coupon.uses,
        percent_off: coupon.percentOff ?? null,
        amount_off_pesewas: coupon.amountOffPesewas ?? null,
        max_uses: coupon.maxUses ?? null,
        expires_at: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString() : null,
      }));
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("coupons")
      .select("code, kind, active, uses, percent_off, amount_off_pesewas, max_uses, expires_at")
      .eq("event_id", eventId);
    return (data ?? [])
      .filter((row) => typeof row.code === "string" && row.code.length > 0 && typeof row.kind === "string")
      .map((row) => ({
        code: row.code as string,
        kind: row.kind as string,
        active: row.active,
        uses: row.uses,
        percent_off: row.percent_off,
        amount_off_pesewas: row.amount_off_pesewas,
        max_uses: row.max_uses,
        expires_at: row.expires_at,
      }));
  } catch {
    return [];
  }
}

export async function loadSales(eventId: string) {
  if (isLocalPreview()) return memoryStore().sales(eventId);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("event_sales", { p_event_id: eventId });
  if (error || !data) return { ticketsSold: 0, facePesewas: 0, buyerTotalPesewas: 0, todayFacePesewas: 0 };
  const row = data as { tickets_sold: number; face_pesewas: number; buyer_total_pesewas: number; today_face_pesewas: number };
  return {
    ticketsSold: row.tickets_sold,
    facePesewas: row.face_pesewas,
    buyerTotalPesewas: row.buyer_total_pesewas,
    todayFacePesewas: row.today_face_pesewas,
  };
}

function couponFromForm(form: FormData): {
  code: string;
  kind: "percent" | "fixed";
  percentOff?: number;
  amountOffPesewas?: number;
  maxUses?: number;
  expiresAt?: number;
} | null {
  const kind = form.get("kind") === "fixed" ? "fixed" : "percent";
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!code) return null;
  const value = String(form.get("value") ?? "");
  let percentOff: number | undefined;
  let amountOffPesewas: number | undefined;
  if (kind === "percent") {
    const raw = Number(value);
    if (!Number.isInteger(raw) || raw < 1 || raw > 100) return null;
    percentOff = raw;
  } else {
    const pesewas = cedisToPesewas(value);
    if (pesewas == null) return null;
    amountOffPesewas = pesewas;
  }
  const maxRaw = String(form.get("maxUses") ?? "").trim();
  let maxUses: number | undefined;
  if (maxRaw) {
    const parsed = Number(maxRaw);
    if (!Number.isInteger(parsed) || parsed < 1) return null;
    maxUses = parsed;
  }
  const expiresRaw = String(form.get("expires") ?? "").trim();
  const expiresAt = expiresRaw ? Date.parse(expiresRaw) : undefined;
  if (expiresRaw && Number.isNaN(expiresAt)) return null;
  return { code, kind, percentOff, amountOffPesewas, maxUses, expiresAt };
}

async function packCallback(eventId: string): Promise<string | undefined> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return undefined;
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}/organizer/events/${eventId}`;
}

function validEventDates(starts: string | null | undefined, ends: string | null | undefined): boolean {
  // Datetime-local inputs are Ghana time (GMT); stored timestamps include their time zone.
  const time = (value: string | null | undefined): number => {
    if (!value) return Number.NaN;
    const local = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value);
    return Date.parse(local ? value + "Z" : value);
  };
  const start = time(starts);
  const end = time(ends);
  return Number.isFinite(start) && Number.isFinite(end) && end > start;
}

function go(path: string, notice?: string): never {
  const url = notice ? `${path}${path.includes("?") ? "&" : "?"}notice=${encodeURIComponent(notice)}` : path;
  redirect(url);
}

export async function handleOrganiserForm(form: FormData) {
  const action = String(form.get("action") ?? "");
  if (isLocalPreview()) {
    await handleLocal(action, form);
    return;
  }
  await handleRemote(action, form);
}

async function handleLocal(action: string, form: FormData): Promise<never> {
  const store = memoryStore();
  if (action === "avatar") {
    const nextName = String(form.get("name") ?? "").trim();
    if (nextName.length >= 2) store.saveProfile(nextName, "");
    go("/organizer/profile", "saved");
  }
  if (action === "profile") {
    store.saveProfile(String(form.get("name") ?? ""), String(form.get("whatsapp") ?? ""));
    go("/organizer", "saved");
  }
  if (action === "event") {
    const price = cedisToPesewas(String(form.get("price") ?? ""));
    const quantity = Number(form.get("quantity"));
    const admits = Number(form.get("admits"));
    if (price == null || !Number.isInteger(quantity) || quantity < 1 || !Number.isInteger(admits) || admits < 1 || admits > 10) {
      go("/organizer/events/new", "needs_fix");
    }
    const event = store.createEvent({
      title: String(form.get("title") ?? "Event"),
      venue: String(form.get("venue") ?? ""),
      startsAt: String(form.get("starts") ?? new Date().toISOString()),
      endsAt: String(form.get("ends") ?? new Date().toISOString()),
      description: String(form.get("description") ?? ""),
      visibility: form.get("visibility") === "private" ? "private" : "public",
      tiers: tierRowsFromForm(form).map((row, index) => ({
        name: row.name,
        pricePesewas: index === 0 ? price : (cedisToPesewas(row.price) ?? 0),
        quantity: index === 0 ? quantity : Math.max(1, Number(row.quantity) || 1),
        admitsCount: admits,
      })),
    });
    adoptDraftDates(event.id);
    await rememberCity(event.id, form);
    go(`/organizer/events/${event.id}`, "saved");
  }
  if (action === "event-update") {
    const eventId = String(form.get("eventId") ?? "");
    const event = store.listMine().find((item) => item.id === eventId);
    if (!event) go("/organizer/events", "needs_fix");
    if (event.status !== "draft") go(`/organizer/events/${eventId}`, "draft_only");
    const price = cedisToPesewas(String(form.get("price") ?? ""));
    const quantity = Number(form.get("quantity"));
    const back = `/organizer/events/${eventId}/edit`;
    if (price == null || !Number.isInteger(quantity) || quantity < 1) go(back, "needs_fix");
    const title = String(form.get("title") ?? "").trim();
    if (!validEventDates(String(form.get("starts") ?? "") || event.startsAt, String(form.get("ends") ?? "") || event.endsAt)) {
      go(back, "draft_dates");
    }
    if (title) event.title = title;
    event.venue = String(form.get("venue") ?? "").trim();
    event.description = String(form.get("description") ?? "").trim();
    const starts = String(form.get("starts") ?? "");
    const ends = String(form.get("ends") ?? "");
    if (starts) event.startsAt = starts;
    if (ends) event.endsAt = ends;
    const tierId = String(form.get("tierId") ?? "");
    const tier = event.tiers.find((item) => item.id === tierId) ?? event.tiers[0];
    if (tier) {
      tier.name = String(form.get("tier") ?? tier.name).trim() || tier.name;
      tier.pricePesewas = price;
      tier.quantity = quantity;
    }
    await rememberCity(eventId, form);
    go(`/organizer/events/${eventId}`, "saved");
  }
  if (action === "delete-tier") {
    const eventId = String(form.get("eventId") ?? "");
    const tierId = String(form.get("tierId") ?? "");
    const back = "/organizer/events/" + eventId + "/tickets";
    const event = store.listMine().find((item) => item.id === eventId);
    if (!event) go("/organizer/events", "needs_fix");
    if (event.tiers.length < 2) go(back, "tier_keep_one");
    const before = event.tiers.length;
    event.tiers = event.tiers.filter((tier) => tier.id !== tierId);
    if (event.tiers.length === before) go(back, "needs_fix");
    go(back, "tier_removed");
  }
  if (action === "publish") {
    const result = store.publish(String(form.get("eventId")));
    if (result.ok) redirect(`/organizer/events/${String(form.get("eventId"))}?published=1`);
    go(`/organizer/events/${String(form.get("eventId"))}`, result.error);
  }
  if (action === "visibility") {
    const visibility = form.get("visibility") === "private" ? "private" : "public";
    store.setVisibility(String(form.get("eventId")), visibility);
    go(`/organizer/events/${String(form.get("eventId"))}`, "saved");
  }
  if (action === "poster") {
    const inspected = await inspectPosterUpload(form.get("poster"));
    if (!inspected.ok) go(`/organizer/events/${String(form.get("eventId"))}`, "poster-type");
    go(`/organizer/events/${String(form.get("eventId"))}`, "poster-stub");
  }
  if (action === "coupon") {
    const eventId = String(form.get("eventId"));
    const back = form.get("from") === "setup" ? `/organizer/events/${eventId}/coupons/new` : `/organizer/events/${eventId}`;
    const saved = couponFromForm(form);
    if (!saved) go(back, "needs_fix");
    const prices = store.listMine().find((item) => item.id === eventId)?.tiers.map((tier) => tier.pricePesewas) ?? [];
    const block = couponBlock(
      "owner",
      saved.kind === "percent" ? { kind: "percent", percent: saved.percentOff } : { kind: "fixed", amountPesewas: saved.amountOffPesewas },
      prices,
    );
    if (block) go(back, block);
    store.upsertCoupon({
      eventId,
      ...saved,
      uses: 0,
      active: true,
    });
    go(`/organizer/events/${eventId}`, "saved");
  }
  if (action === "pack") {
    const eventId = String(form.get("eventId"));
    const started = await startPackPurchase({
      eventId,
      size: Number(form.get("size")),
      idempotencyKey: String(form.get("idempotencyKey") ?? ""),
      callbackUrl: await packCallback(eventId),
    });
    if (!started.ok) {
      if (started.error === "config_missing") throw new ConfigMissingError();
      go(`/organizer/events/${eventId}`, started.error === "paystack_missing" ? "paystack_missing" : "needs_fix");
    }
    if (started.mode === "local-stub") {
      recordLocalPackTest(started.reference);
      go(`/organizer/events/${eventId}`, "pack");
    }
    if ("authorizationUrl" in started && started.authorizationUrl) redirect(started.authorizationUrl);
    go(`/organizer/events/${eventId}`, "pack-pending");
  }
  if (action === "invalidate") {
    store.invalidateCoupon(String(form.get("eventId")), String(form.get("code") ?? ""));
    go(`/organizer/events/${String(form.get("eventId"))}`, "saved");
  }
  if (action === "recipient") {
    const name = String(form.get("accountName") ?? "");
    const network = String(form.get("network") ?? "mtn");
    const accountNumber = String(form.get("accountNumber") ?? "");
    const saved = store.saveRecipient({ accountName: name, network, accountNumber, status: "pending" });
    go("/organizer/get-paid", saved.status === "needs_fix" ? "needs_fix" : "pending");
  }
  if (action === "save-tier" || action === "check-in" || action === "not-going") {
    const eventId = String(form.get("eventId") ?? "");
    const back = `/organizer/events/${eventId}/${action === "save-tier" ? "tickets" : "guests"}`;
    if (action === "save-tier") {
      const year = Number(form.get("year") ?? new Date().getUTCFullYear());
      const input = tierInput(form, Number.isInteger(year) ? year : new Date().getUTCFullYear());
      if (!input) go(back, "needs_fix");
      const saved = saveTierLocal({ eventId, tierId: String(form.get("tierId") ?? ""), ...input });
      go(back, saved.ok ? "saved" : saved.error);
    }
    const guestId = String(form.get("guestId") ?? "");
    if (action === "check-in") {
      const saved = checkInLocal(eventId, guestId);
      go(back, saved.ok ? "checked_in" : saved.error);
    }
    const saved = notGoingLocal(eventId, guestId);
    go(back, saved.ok ? "not_going_saved" : saved.error);
  }
  const eventId = String(form.get("eventId") ?? "");
  if (action === "getting-in") {
    saveGettingInLocal(eventId, String(form.get("venue") ?? ""), String(form.get("instructions") ?? ""), form.get("holdersOnly") === "on");
    go(`/organizer/events/${eventId}/getting-in`, "saved");
  }
  if (action === "ticket-qr") {
    const managed = await loadManaged(eventId);
    const notice = saveTicketQrLocal(eventId, form.get("qrMode") === "fixed", form.get("wallet") === "on", managed?.ticketsSold ?? 0);
    go(`/organizer/events/${eventId}/ticket-qr`, notice);
  }
  if (action === "whatsapp-sales") {
    const notice = saveWhatsappLocal(eventId, form.get("sales") === "on", String(form.get("code") ?? ""));
    go(`/organizer/events/${eventId}/whatsapp`, notice);
  }
  if (action === "promoter-link") {
    const notice = savePromoterLocal(eventId, String(form.get("name") ?? ""), String(form.get("code") ?? ""), String(form.get("note") ?? ""));
    go(`/organizer/events/${eventId}/promoters`, notice);
  }
  const setup = saveSetupLocal(action, form, "owner");
  if (setup) go(setup.path, setup.notice);
  go("/organizer");
}


async function maybeStorePoster(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizerId: string,
  eventId: string,
  form: FormData,
): Promise<PosterNotice> {
  const file = form.get("poster");
  // No file chosen: keep the current poster and report nothing.
  if (!(file instanceof File) || file.size === 0) return null;
  const inspected = await inspectPosterUpload(file);
  if (!inspected.ok) return "poster-type";
  let objectPath: string;
  try {
    objectPath = posterStoragePath(organizerId, eventId, inspected.ext);
  } catch {
    return "poster-store";
  }
  const bucket = postersBucketName();
  const storageClient = createServiceClient() ?? supabase;
  const uploaded = await storageClient.storage.from(bucket).upload(objectPath, inspected.bytes, {
    contentType: inspected.mime,
    upsert: false,
  });
  if (uploaded.error) return "poster-store";
  const publicUrl = storageClient.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
  if (!publicUrl) {
    await storageClient.storage.from(bucket).remove([objectPath]).catch(() => undefined);
    return "poster-store";
  }
  const saved = await supabase
    .from("events")
    .update({ poster_url: publicUrl })
    .eq("id", eventId)
    .eq("organizer_id", organizerId)
    .select("id");
  if (saved.error || !saved.data?.length) {
    await storageClient.storage.from(bucket).remove([objectPath]).catch(() => undefined);
    return "poster-store";
  }
  return null;
}

type PosterNotice = "poster-type" | "poster-store" | null;

function tierRpcSaved(data: unknown, error: unknown): boolean {
  // organiser_save_tier reports validation and permission failures in its returned JSON.
  return (
    !error &&
    data !== null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    (data as { ok?: unknown }).ok === true
  );
}

async function provisionOrganiser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: { id: string; email?: string | null },
): Promise<{ id: string; display_name: string } | null> {
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("user_id", user.id).maybeSingle();
  let name = organiserDisplayName({
    profileName: profile?.display_name ?? null,
    email: user.email ?? null,
  });
  if (name.trim().length < 2) name = "Organiser";
  const created = await supabase.rpc("create_organizer", {
    p_display_name: name.slice(0, 80),
    p_whatsapp: "",
  });
  if (created.error) return null;
  const { data: orgs } = await supabase.from("organizers").select("id, display_name").limit(1);
  const org = orgs?.[0];
  if (!org) return null;
  return { id: org.id as string, display_name: String(org.display_name ?? name) };
}


function tierRowsFromForm(form: FormData): { id: string; name: string; price: string; quantity: string }[] {
  const names = form.getAll("tier").map((value) => String(value));
  const prices = form.getAll("price").map((value) => String(value));
  const quantities = form.getAll("quantity").map((value) => String(value));
  const ids = form.getAll("tierId").map((value) => String(value));
  return names.map((name, index) => ({
    id: ids[index] ?? "",
    name: name.trim() || "General",
    price: prices[index] ?? "",
    quantity: quantities[index] ?? "",
  }));
}

async function rememberCity(eventId: string, form: FormData): Promise<void> {
  const city = normaliseCity(String(form.get("city") ?? ""));
  if (!city || !eventId) return;
  const jar = await cookies();
  jar.set(cityCookieName(eventId), city, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
  });
}

async function handleRemote(action: string, form: FormData): Promise<never> {
  const supabase = await createClient();
  const auth = await getAuthenticatedUser(supabase);
  if (auth.transientError) throw new TransientAuthError();
  if (!auth.user) redirect("/auth/sign-in?returnTo=/organizer");
  const user = { user: auth.user };

  if (action === "avatar") {
    const { data: orgs } = await supabase.from("organizers").select("id, display_name").limit(1);
    let org = orgs?.[0];
    if (!org) {
      org = (await provisionOrganiser(supabase, user.user)) ?? undefined;
    }
    if (!org) go("/organizer/profile", "organiser_setup_failed");
    const nextName = String(form.get("name") ?? "").trim();
    if (nextName.length >= 2) {
      await supabase.from("organizers").update({ display_name: nextName.slice(0, 80) }).eq("id", org.id);
    }
    const file = form.get("avatar");
    if (file instanceof File && file.size > 0) {
      const inspected = await inspectPosterUpload(file);
      if (!inspected.ok) go("/organizer/profile", "photo-type");
      const organizer = safeStorageSegment(String(org.id));
      const objectPath = organizer + "/avatar/" + crypto.randomUUID() + "." + inspected.ext;
      const bucket = postersBucketName();
      const storageClient = createServiceClient() ?? supabase;
      const uploaded = await storageClient.storage.from(bucket).upload(objectPath, inspected.bytes, {
        contentType: inspected.mime,
        upsert: true,
      });
      if (uploaded.error) go("/organizer/profile", "photo-store");
      const publicUrl = storageClient.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
      if (!publicUrl) go("/organizer/profile", "photo-store");
      const savedPhoto = await supabase.from("organizers").update({ logo_url: publicUrl }).eq("id", org.id).select("id");
      if (savedPhoto.error || !savedPhoto.data?.length) go("/organizer/profile", "photo-store");
    }
    go("/organizer/profile", "saved");
  }

  if (action === "profile") {
    await supabase.rpc("create_organizer", {
      p_display_name: String(form.get("name") ?? ""),
      p_whatsapp: String(form.get("whatsapp") ?? ""),
    });
    go("/organizer", "saved");
  }

  const { data: orgs } = await supabase.from("organizers").select("id, display_name").limit(1);
  let org = orgs?.[0];
  if (!org) {
    org = (await provisionOrganiser(supabase, user.user)) ?? undefined;
    if (!org) go("/organizer", "organiser_setup_failed");
  }

  if (action === "event") {
    const price = cedisToPesewas(String(form.get("price") ?? ""));
    const quantity = Number(form.get("quantity"));
    const admits = Number(form.get("admits"));
    if (price == null || quantity < 1 || admits < 1 || admits > 10) go("/organizer/events/new", "needs_fix");
    const slug = slugify(String(form.get("title") ?? "event"));
    const { data: event, error } = await supabase
      .from("events")
      .insert({
        organizer_id: org.id,
        title: String(form.get("title") ?? "").trim(),
        slug,
        status: "draft",
        visibility: form.get("visibility") === "private" ? "private" : "public",
        venue_name: String(form.get("venue") ?? ""),
        description: String(form.get("description") ?? ""),
        starts_at: String(form.get("starts") ?? ""),
        ends_at: String(form.get("ends") ?? ""),
        poster_url: POSTER,
        is_example: false,
      })
      .select("id")
      .single();
    if (error || !event) go("/organizer/events/new", "needs_fix");
    await supabase.from("ticket_tiers").insert({
      event_id: event.id,
      name: String(form.get("tier") ?? "General"),
      price_pesewas: price,
      quantity,
      admits_count: admits,
    });
    const extraRows = tierRowsFromForm(form).slice(1);
    for (const row of extraRows) {
      const extraPrice = cedisToPesewas(row.price);
      const extraQty = Number(row.quantity);
      if (extraPrice == null || !Number.isInteger(extraQty) || extraQty < 1) continue;
      await supabase.from("ticket_tiers").insert({
        event_id: event.id,
        name: row.name,
        price_pesewas: extraPrice,
        quantity: extraQty,
        admits_count: admits,
      });
    }
    await rememberCity(event.id, form);
    const posterNotice = await maybeStorePoster(supabase, String(org.id), event.id, form);
    go(`/organizer/events/${event.id}`, posterNotice ?? "saved");
  }

  if (action === "event-update") {
    const editId = String(form.get("eventId") ?? "");
    const back = `/organizer/events/${editId}/edit`;
    const manage = `/organizer/events/${editId}`;
    if (!editId) go("/organizer/events", "needs_fix");
    const { data: current, error: currentError } = await supabase
      .from("events")
      .select("id, status, starts_at, ends_at")
      .eq("id", editId)
      .eq("organizer_id", org.id)
      .maybeSingle();
    if (currentError || !current) go("/organizer/events", "draft_save_failed");
    if (current.status !== "draft") go(manage, "draft_only");
    const price = cedisToPesewas(String(form.get("price") ?? ""));
    const quantity = Number(form.get("quantity"));
    const title = String(form.get("title") ?? "").trim();
    if (!title || price == null || !Number.isInteger(quantity) || quantity < 1) go(back, "draft_details");
    const starts = String(form.get("starts") ?? "");
    const ends = String(form.get("ends") ?? "");
    if (!validEventDates(starts || current.starts_at, ends || current.ends_at)) go(back, "draft_dates");
    const patch: {
      title: string;
      venue_name: string;
      description: string;
      starts_at?: string;
      ends_at?: string;
    } = {
      title,
      venue_name: String(form.get("venue") ?? "").trim(),
      description: String(form.get("description") ?? "").trim(),
    };
    if (starts) patch.starts_at = starts;
    if (ends) patch.ends_at = ends;
    const tierId = String(form.get("tierId") ?? "");
    const tierResult = tierId
      ? await supabase
          .from("ticket_tiers")
          .select("sales_opens_at, sales_closes_at, hide_after_close, max_per_order")
          .eq("id", tierId)
          .eq("event_id", editId)
          .maybeSingle()
      : null;
    const tier = tierResult?.data ?? null;
    if (tierId && (tierResult?.error || !tier)) go(back, "draft_tier_missing");
    // RLS limits the update to events owned by the signed-in organiser.
    // The status condition also stops a draft that was published concurrently.
    const { data: updated, error } = await supabase
      .from("events")
      .update(patch)
      .eq("id", editId)
      .eq("organizer_id", org.id)
      .eq("status", "draft")
      .select("id")
      .maybeSingle();
    if (error) go(back, "draft_save_failed");
    if (!updated) go(manage, "draft_only");
    if (tier) {
      const { data: savedTier, error: tierError } = await supabase.rpc("organiser_save_tier", {
        p_event_id: editId,
        p_tier_id: tierId,
        p_name: String(form.get("tier") ?? "General").trim() || "General",
        p_price_pesewas: price,
        p_quantity: quantity,
        p_sales_opens_at: asSqlRpcOptional(tier.sales_opens_at ?? null),
        p_sales_closes_at: asSqlRpcOptional(tier.sales_closes_at ?? null),
        p_hide_after_close: tier.hide_after_close ?? false,
        p_max_per_order: asSqlRpcOptional(tier.max_per_order ?? null),
      });
      // The RPC reports validation and permission failures in its returned JSON.
      const tierSaved =
        savedTier !== null &&
        typeof savedTier === "object" &&
        !Array.isArray(savedTier) &&
        savedTier.ok === true;
      if (tierError || !tierSaved) go(back, "draft_tier_failed");
    }
    const submitted = tierRowsFromForm(form);
    const { data: existingTiers } = await supabase.from("ticket_tiers").select("id").eq("event_id", editId);
    const keep = new Set(submitted.map((row) => row.id).filter(Boolean));
    for (const row of submitted.slice(1)) {
      const extraPrice = cedisToPesewas(row.price);
      const extraQty = Number(row.quantity);
      if (extraPrice == null || !Number.isInteger(extraQty) || extraQty < 1) go(back, "draft_tier_failed");
      if (row.id) {
        // ticket_tiers has no UPDATE policy, so a direct update silently changes 0 rows.
        // The security-definer RPC updates the tier and checks event ownership.
        const { data: current } = await supabase
          .from("ticket_tiers")
          .select("sales_opens_at, sales_closes_at, hide_after_close, max_per_order")
          .eq("id", row.id)
          .eq("event_id", editId)
          .maybeSingle();
        if (!current) go(back, "draft_tier_failed");
        const { data: savedExtra, error: extraError } = await supabase.rpc("organiser_save_tier", {
          p_event_id: editId,
          p_tier_id: row.id,
          p_name: row.name,
          p_price_pesewas: extraPrice,
          p_quantity: extraQty,
          p_sales_opens_at: asSqlRpcOptional(current.sales_opens_at ?? null),
          p_sales_closes_at: asSqlRpcOptional(current.sales_closes_at ?? null),
          p_hide_after_close: current.hide_after_close ?? false,
          p_max_per_order: asSqlRpcOptional(current.max_per_order ?? null),
        });
        if (!tierRpcSaved(savedExtra, extraError)) go(back, "draft_tier_failed");
      } else {
        const inserted = await supabase.from("ticket_tiers").insert({
          event_id: editId,
          name: row.name,
          price_pesewas: extraPrice,
          quantity: extraQty,
          admits_count: 1,
        });
        if (inserted.error) go(back, "draft_tier_failed");
      }
    }
    const remaining = existingTiers ?? [];
    if (remaining.length > 1 && keep.size > 0) {
      for (const existing of remaining) {
        if (keep.has(existing.id)) continue;
        if (remaining.length - 1 < 1) continue;
        const sold = await supabase.from("order_items").select("id", { count: "exact", head: true }).eq("tier_id", existing.id);
        if ((sold.count ?? 0) > 0) continue;
        const removed = await supabase.from("ticket_tiers").delete().eq("id", existing.id).eq("event_id", editId).select("id");
        if (removed.error || !removed.data?.length) {
          const service = createServiceClient();
          if (service) await service.from("ticket_tiers").delete().eq("id", existing.id).eq("event_id", editId);
        }
      }
    }
    await rememberCity(editId, form);
    const posterNotice = await maybeStorePoster(supabase, String(org.id), editId, form);
    go(manage, posterNotice ?? "saved");
  }

  const eventId = String(form.get("eventId") ?? "");
  if (action === "delete-tier") {
    const back = "/organizer/events/" + eventId + "/tickets";
    const tierId = String(form.get("tierId") ?? "");
    if (!eventId || !tierId) go(back, "needs_fix");
    const { data: owned } = await supabase
      .from("events")
      .select("id")
      .eq("id", eventId)
      .eq("organizer_id", org.id)
      .maybeSingle();
    if (!owned) go(back, "needs_fix");
    const { data: tiers } = await supabase.from("ticket_tiers").select("id").eq("event_id", eventId);
    if ((tiers ?? []).length < 2) go(back, "tier_keep_one");
    const sold = await supabase.from("order_items").select("id", { count: "exact", head: true }).eq("tier_id", tierId);
    if ((sold.count ?? 0) > 0) go(back, "tier_has_sales");
    const removed = await supabase.from("ticket_tiers").delete().eq("id", tierId).eq("event_id", eventId).select("id");
    if (removed.error || !removed.data?.length) {
      const service = createServiceClient();
      if (!service) go(back, "tier_unavailable");
      const forced = await service.from("ticket_tiers").delete().eq("id", tierId).eq("event_id", eventId).select("id");
      if (forced.error || !forced.data?.length) go(back, "tier_unavailable");
    }
    go(back, "tier_removed");
  }
  if (action === "publish") {
    const { data: tiers, error: tierError } = await supabase
      .from("ticket_tiers")
      .select("id, name, quantity")
      .eq("event_id", eventId);
    if (tierError) {
      throw new PublishValidationError(
        eventId,
        "needs_tier",
        "Could not verify ticket types for this event. Please try again.",
      );
    }
    if (!hasValidTicketTier(tiers ?? [])) {
      throw new PublishValidationError(eventId, "needs_tier", NOTICES.needs_tier);
    }
    const { data } = await supabase.rpc("publish_event", { p_event_id: eventId });
    const result = data as { ok?: boolean; error?: string } | null;
    if (result?.ok) redirect(`/organizer/events/${eventId}?published=1`);
    go(`/organizer/events/${eventId}`, result?.error ?? "needs_payout");
  }
  if (action === "visibility") {
    const visibility = form.get("visibility") === "private" ? "private" : "public";
    await supabase.from("events").update({ visibility }).eq("id", eventId);
    go(`/organizer/events/${eventId}`, "saved");
  }
  if (action === "poster") {
    const inspected = await inspectPosterUpload(form.get("poster"));
    if (!inspected.ok) go(`/organizer/events/${eventId}`, "poster-type");
    const { data: owned } = await supabase
      .from("events")
      .select("id, organizer_id")
      .eq("id", eventId)
      .eq("organizer_id", org.id)
      .maybeSingle();
    if (!owned) go(`/organizer/events/${eventId}`, "needs_fix");
    let objectPath: string;
    try {
      objectPath = posterStoragePath(String(org.id), eventId, inspected.ext);
    } catch {
      go(`/organizer/events/${eventId}`, "needs_fix");
    }
    const bucket = postersBucketName();
    const storageClient = createServiceClient() ?? supabase;
    const uploaded = await storageClient.storage.from(bucket).upload(objectPath, inspected.bytes, {
      contentType: inspected.mime,
      upsert: false,
    });
    if (uploaded.error) go(`/organizer/events/${eventId}`, "poster-store");
    const publicUrl = storageClient.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
    if (!publicUrl) {
      await storageClient.storage.from(bucket).remove([objectPath]).catch(() => undefined);
      go(`/organizer/events/${eventId}`, "poster-store");
    }
    const saved = await supabase
      .from("events")
      .update({ poster_url: publicUrl })
      .eq("id", eventId)
      .eq("organizer_id", org.id)
      .select("id");
    if (saved.error || !saved.data?.length) {
      await storageClient.storage.from(bucket).remove([objectPath]).catch(() => undefined);
      go(`/organizer/events/${eventId}`, "poster-store");
    }
    go(`/organizer/events/${eventId}`, "saved");
  }
  if (action === "coupon") {
    const back = form.get("from") === "setup" ? `/organizer/events/${eventId}/coupons/new` : `/organizer/events/${eventId}`;
    const saved = couponFromForm(form);
    if (!saved) go(back, "needs_fix");
    const managed = await loadManaged(eventId);
    if (!managed) go(back, "needs_fix");
    const block = couponBlock(
      managed.role,
      saved.kind === "percent" ? { kind: "percent", percent: saved.percentOff } : { kind: "fixed", amountPesewas: saved.amountOffPesewas },
      managed.event.tiers.map((tier) => tier.pricePesewas),
    );
    if (block) go(back, block);
    const { error } = await supabase.from("coupons").insert({
      event_id: eventId,
      code: saved.code,
      kind: saved.kind,
      percent_off: saved.percentOff ?? null,
      amount_off_pesewas: saved.amountOffPesewas ?? null,
      max_uses: saved.maxUses ?? null,
      expires_at: saved.expiresAt ? new Date(saved.expiresAt).toISOString() : null,
      active: true,
    });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("coupon_limit")) go(back, "coupon_limit");
      if (message.includes("coupon_price")) go(back, "coupon_price");
      go(back, "needs_fix");
    }
    go(`/organizer/events/${eventId}`, "saved");
  }
  if (action === "pack") {
    const { data: owned } = await supabase.from("events").select("id").eq("id", eventId).maybeSingle();
    if (!owned) go(`/organizer/events/${eventId}`, "needs_fix");
    const started = await startPackPurchase({
      eventId,
      size: Number(form.get("size")),
      idempotencyKey: String(form.get("idempotencyKey") ?? ""),
      email: user.user.email ?? undefined,
      callbackUrl: await packCallback(eventId),
    });
    if (!started.ok) {
      if (started.error === "config_missing") throw new ConfigMissingError();
      go(`/organizer/events/${eventId}`, started.error === "paystack_missing" ? "paystack_missing" : "needs_fix");
    }
    if ("authorizationUrl" in started && started.authorizationUrl) redirect(started.authorizationUrl);
    go(`/organizer/events/${eventId}`, "pack-pending");
  }
  if (action === "invalidate") {
    await supabase.from("coupons").update({ active: false }).eq("event_id", eventId).eq("code", String(form.get("code") ?? "").toUpperCase());
    go(`/organizer/events/${eventId}`, "saved");
  }
  if (action === "save-tier") {
    const year = Number(form.get("year") ?? new Date().getUTCFullYear());
    const input = tierInput(form, Number.isInteger(year) ? year : new Date().getUTCFullYear());
    const back = `/organizer/events/${eventId}/tickets`;
    if (!input) go(back, "needs_fix");
    const { error } = await supabase.rpc("organiser_save_tier", {
      p_event_id: eventId,
      p_tier_id: asSqlRpcOptional(String(form.get("tierId") ?? "") || null),
      p_name: input.name,
      p_price_pesewas: input.pricePesewas,
      p_quantity: input.quantity,
      p_sales_opens_at: asSqlRpcOptional(input.salesOpensAt ?? null),
      p_sales_closes_at: asSqlRpcOptional(input.salesClosesAt ?? null),
      p_hide_after_close: input.hideAfterClose,
      p_max_per_order: asSqlRpcOptional(input.maxPerOrder ?? null),
    });
    go(back, error ? "tier_unavailable" : "saved");
  }
  if (action === "check-in" || action === "not-going") {
    const back = `/organizer/events/${eventId}/guests`;
    const ids = ticketIdsFromForm(form);
    if (ids.length === 0) go(back, "needs_fix");
    const fn = action === "check-in" ? "organiser_check_in" : "organiser_mark_not_going";
    let notice = action === "check-in" ? "checked_in" : "not_going_saved";
    for (const ticketId of ids) {
      const { data, error } = await supabase.rpc(fn, { p_event_id: eventId, p_ticket_id: ticketId });
      if (error) notice = "checkin_unavailable";
      const result = data as { ok?: boolean; error?: string } | null;
      if (result && result.ok === false) notice = result.error === "paid" ? "not_going_paid" : "needs_fix";
    }
    go(back, notice);
  }
  if (action === "recipient") {
    await saveRemoteRecipient(org.id, String(org.display_name), form);
  }
  if (action === "getting-in" || action === "ticket-qr" || action === "whatsapp-sales" || action === "promoter-link") {
    await saveRemoteManage(supabase, action, form);
  }
  if (action === "guest-list" || action === "host-invite" || action === "lineup" || action === "event-days") {
    const managed = eventId ? await loadManaged(eventId) : null;
    const role = managed?.role === "owner" ? "owner" : "cohost";
    const setup = await saveSetupRemote(action, form, role);
    if (setup) go(setup.path, setup.notice);
  }
  go("/organizer");
}

async function saveRemoteManage(supabase: Awaited<ReturnType<typeof createClient>>, action: string, form: FormData): Promise<never> {
  const eventId = String(form.get("eventId") ?? "");
  const managed = await loadManaged(eventId);
  if (!managed || managed.local) go("/organizer", "settings_unavailable");
  if (action === "getting-in") {
    const venue = String(form.get("venue") ?? "").trim().slice(0, 120);
    const instructions = String(form.get("instructions") ?? "").slice(0, 500);
    const holders = form.get("holdersOnly") === "on";
    const venueWrite = await supabase.from("events").update({ venue_name: venue }).eq("id", eventId);
    const textWrite = await supabase.from("event_getting_in").upsert({
      event_id: eventId,
      instructions,
      holders_only: holders,
      updated_at: new Date().toISOString(),
    });
    go(`/organizer/events/${eventId}/getting-in`, venueWrite.error || textWrite.error ? "settings_unavailable" : "saved");
  }
  if (action === "ticket-qr") {
    const fixed = form.get("qrMode") === "fixed";
    if (fixed && managed.ticketsSold > 0 && !managed.fixedQr) go(`/organizer/events/${eventId}/ticket-qr`, "qr_locked");
    const write = await supabase
      .from("events")
      .update({ fixed_qr: fixed, wallet_backup_qr: form.get("wallet") === "on" })
      .eq("id", eventId);
    go(`/organizer/events/${eventId}/ticket-qr`, write.error ? "settings_unavailable" : "saved");
  }
  if (action === "whatsapp-sales") {
    if (managed.role !== "owner") go(`/organizer/events/${eventId}/whatsapp`, "owner_only");
    const code = normalizeCode(String(form.get("code") ?? "")).slice(0, 16);
    if (code.length < 4) go(`/organizer/events/${eventId}/whatsapp`, "needs_code");
    const write = await supabase.from("events").update({ whatsapp_sales: form.get("sales") === "on", whatsapp_code: code }).eq("id", eventId);
    const ownerOnly = write.error?.code === "42501" || write.error?.message.includes("owner_only");
    go(`/organizer/events/${eventId}/whatsapp`, write.error ? (ownerOnly ? "owner_only" : "settings_unavailable") : "saved");
  }
  if (action !== "promoter-link") go("/organizer");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const code = normalizeCode(String(form.get("code") ?? "")).slice(0, 24);
  if (!name || !code) go(`/organizer/events/${eventId}/promoters`, "link_invalid");
  const write = await supabase.from("promoter_links").insert({
    event_id: eventId,
    name,
    code,
    note: String(form.get("note") ?? "").trim().slice(0, 160),
    opens_count: 0,
    tickets_count: 0,
    sales_pesewas: 0,
  });
  go(`/organizer/events/${eventId}/promoters`, write.error ? "link_invalid" : "saved");
}

async function saveRemoteRecipient(organizerId: string, displayName: string, form: FormData): Promise<never> {
  const accountName = String(form.get("accountName") ?? "").trim();
  const network = String(form.get("network") ?? "mtn");
  const accountNumber = String(form.get("accountNumber") ?? "").replace(/\s/g, "");
  const mismatch = accountName.toLowerCase() !== displayName.trim().toLowerCase();
  const service = createServiceClient();
  const paystack = readPaystackSecret();
  if (!mismatch && paystack.state === "missing") throw new ConfigMissingError();
  const secret = paystack.state === "set" ? paystack.value : undefined;
  let status: "pending" | "verified" | "needs_fix" = mismatch ? "needs_fix" : "pending";
  let code: string | null = null;
  if (!mismatch && secret && service) {
    try {
      const bank = network === "telecel" ? "VOD" : network === "at" ? "ATL" : "MTN";
      const created = await createTestRecipient(
        { name: accountName, accountNumber, bankCode: bank, type: "mobile_money" },
        secret,
      );
      if ("recipientCode" in created) {
        status = "verified";
        code = created.recipientCode;
      }
    } catch {
      status = "pending";
    }
  }
  if (service) {
    await service.rpc("save_test_recipient", {
      p_organizer_id: organizerId,
      p_kind: "mobile_money",
      p_account_number: accountNumber,
      p_bank_code: network === "telecel" ? "VOD" : network === "at" ? "ATL" : "MTN",
      p_account_name: accountName,
      p_network: network,
      p_recipient_code: asSqlRpcOptional(code ?? null),
      p_status: String(status),
    });
  }
  go("/organizer/get-paid", status);
}
