import { normalizeGhanaPhone } from "@/lib/checkout/phone";
import { isLocalPreview } from "@/lib/checkout/memory";
import {
  clip,
  contactOk,
  parseAge,
  parseArtists,
  parseDays,
  parsePasses,
  type ArtistDraft,
  type ContactChannel,
  type DayDraft,
  type DaySpan,
  type HostRole,
  type PassDraft,
  type SetupRole,
} from "@/lib/organizer/setup-model";
import { asSqlRpcOptional } from "@/lib/supabase/sql-rpc-null";
import { createClient } from "@/lib/supabase/server";

export type SetupResult = { path: string; notice: string };

type GuestRow = { eventId: string; name: string; channel: ContactChannel; contact: string };
type HostRow = { eventId: string; channel: ContactChannel; contact: string; role: HostRole };
type LineupRow = {
  artists: ArtistDraft[];
  age: string;
  dress: string;
  doors: string;
  reentry: boolean;
  parking: string;
  access: string;
};
type DatesRow = { span: DaySpan; days: DayDraft[]; passes: PassDraft[] };

type SetupMemory = {
  guests: GuestRow[];
  hosts: HostRow[];
  lineup: Record<string, LineupRow>;
  dates: Record<string, DatesRow>;
};

function memory(): SetupMemory {
  const bag = globalThis as { __myticketSetup?: SetupMemory };
  bag.__myticketSetup ??= { guests: [], hosts: [], lineup: {}, dates: {} };
  return bag.__myticketSetup;
}

function eventPath(form: FormData, leaf: string): string {
  const eventId = String(form.get("eventId") ?? "");
  if (!eventId) return "/organizer/events/new/dates";
  return `/organizer/events/${eventId}/${leaf}`;
}

function channelOf(value: FormDataEntryValue | null): ContactChannel {
  return value === "email" ? "email" : "phone";
}

function hostRoleOf(value: FormDataEntryValue | null): HostRole {
  return value === "cohost" ? "cohost" : "gate";
}

function storedContact(channel: ContactChannel, raw: string): string | null {
  if (channel === "phone") return normalizeGhanaPhone(raw);
  const email = raw.trim().toLowerCase();
  return contactOk("email", email) ? email : null;
}

export function loadLineup(eventId: string): LineupRow | null {
  if (!isLocalPreview()) return null;
  return memory().lineup[eventId] ?? null;
}

export function loadDates(eventId: string): DatesRow | null {
  if (!isLocalPreview()) return null;
  return memory().dates[eventId] ?? null;
}

export function loadHostRows(eventId: string): HostRow[] {
  if (!isLocalPreview()) return [];
  return memory().hosts.filter((row) => row.eventId === eventId);
}

export async function loadLineupRemote(eventId: string): Promise<{ row: LineupRow | null; gap: string | null }> {
  if (isLocalPreview()) return { row: loadLineup(eventId), gap: null };
  try {
    const supabase = await createClient();
    const artists = await supabase.from("event_lineup").select("name, detail, sort_order").eq("event_id", eventId).order("sort_order");
    const notes = await supabase.from("event_good_to_know").select("age, dress_code, doors, reentry, parking, access_note").eq("event_id", eventId).maybeSingle();
    if (artists.error || notes.error) return { row: null, gap: "The database update is not applied, so this is not saved yet." };
    if (!notes.data && (artists.data ?? []).length === 0) return { row: null, gap: null };
    return {
      row: {
        artists: (artists.data ?? []).map((artist) => ({ name: artist.name, detail: artist.detail ?? "" })),
        age: notes.data?.age ?? "",
        dress: notes.data?.dress_code ?? "",
        doors: notes.data?.doors ?? "",
        reentry: Boolean(notes.data?.reentry),
        parking: notes.data?.parking ?? "",
        access: notes.data?.access_note ?? "",
      },
      gap: null,
    };
  } catch {
    return { row: null, gap: "The database update is not applied, so this is not saved yet." };
  }
}

export async function loadDatesRemote(eventId: string): Promise<{ row: DatesRow | null; gap: string | null }> {
  if (isLocalPreview()) return { row: loadDates(eventId), gap: null };
  try {
    const supabase = await createClient();
    const days = await supabase.from("event_days").select("label, hours, sort_order").eq("event_id", eventId).order("sort_order");
    const passes = await supabase.from("event_passes").select("name, cover_label, price_pesewas, quantity, sort_order").eq("event_id", eventId).order("sort_order");
    const span = await supabase.from("events").select("day_span").eq("id", eventId).maybeSingle();
    if (days.error || passes.error || span.error) return { row: null, gap: "The database update is not applied, so this is not saved yet." };
    return {
      row: {
        span: span.data?.day_span === "several" ? "several" : "one",
        days: (days.data ?? []).map((day) => ({ label: day.label, hours: day.hours ?? "" })),
        passes: (passes.data ?? []).map((pass) => ({
          name: pass.name,
          cover: pass.cover_label ?? "",
          pricePesewas: pass.price_pesewas,
          left: pass.quantity,
        })),
      },
      gap: null,
    };
  } catch {
    return { row: null, gap: "The database update is not applied, so this is not saved yet." };
  }
}

export async function loadHostsRemote(eventId: string): Promise<{ rows: HostRow[]; gap: string | null }> {
  if (isLocalPreview()) return { rows: loadHostRows(eventId), gap: null };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("host_invites").select("channel, contact, role").eq("event_id", eventId).order("created_at");
    if (error) return { rows: [], gap: "The database update is not applied, so invites are not listed yet." };
    return {
      rows: (data ?? []).map((row) => ({
        eventId,
        channel: row.channel === "email" ? "email" : "phone",
        contact: row.contact,
        role: row.role === "cohost" ? "cohost" : "gate",
      })),
      gap: null,
    };
  } catch {
    return { rows: [], gap: "The database update is not applied, so invites are not listed yet." };
  }
}

function remoteNotice(error: { message?: string; code?: string } | null, ok: string, denied: string): string {
  if (!error) return ok;
  const message = error.message ?? "";
  if (message.includes("coupon_limit")) return "coupon_limit";
  if (message.includes("coupon_price")) return "coupon_price";
  if (message.includes("owner_only_dates")) return "owner_only_dates";
  if (message.includes("day_limit")) return "day_limit";
  if (message.includes("owner_only") || error.code === "42501") return denied;
  return "setup_unavailable";
}

export function saveSetupLocal(action: string, form: FormData, role: SetupRole): SetupResult | null {
  const eventId = String(form.get("eventId") ?? "");
  if (action === "guest-list") {
    const path = `${eventPath(form, "guests")}?add=1`;
    if (role !== "owner") return { path, notice: "owner_only_guest" };
    const name = clip(String(form.get("name") ?? ""), 80);
    const channel = channelOf(form.get("channel"));
    const contact = storedContact(channel, String(form.get("contact") ?? ""));
    if (!eventId || !name || !contact) return { path, notice: "needs_fix" };
    memory().guests.push({ eventId, name, channel, contact });
    return { path: eventPath(form, "guests"), notice: "guest_recorded" };
  }
  if (action === "host-invite") {
    const path = `${eventPath(form, "hosts")}?add=1`;
    if (role !== "owner") return { path, notice: "owner_only_host" };
    const channel = channelOf(form.get("channel"));
    const contact = storedContact(channel, String(form.get("contact") ?? ""));
    if (!eventId || !contact) return { path, notice: "needs_fix" };
    memory().hosts.push({ eventId, channel, contact, role: hostRoleOf(form.get("role")) });
    return { path: eventPath(form, "hosts"), notice: "host_recorded" };
  }
  if (action === "lineup") {
    const path = eventPath(form, "lineup");
    const artists = parseArtists(form);
    const ageRaw = String(form.get("age") ?? "");
    if (!eventId || !artists || (ageRaw && !parseAge(ageRaw))) return { path, notice: "needs_fix" };
    memory().lineup[eventId] = {
      artists,
      age: ageRaw,
      dress: clip(String(form.get("dress") ?? ""), 80),
      doors: clip(String(form.get("doors") ?? ""), 80),
      reentry: form.get("reentry") === "on",
      parking: clip(String(form.get("parking") ?? ""), 160),
      access: clip(String(form.get("access") ?? ""), 160),
    };
    return { path, notice: "saved" };
  }
  if (action === "event-days") {
    const path = eventId ? eventPath(form, "dates") : "/organizer/events/new/dates";
    if (role !== "owner") return { path, notice: "owner_only_dates" };
    const days = parseDays(form);
    const passes = parsePasses(form);
    if (!days || !passes) return { path, notice: days ? "needs_fix" : "day_limit" };
    const span: DaySpan = form.get("span") === "one" ? "one" : "several";
    const key = eventId || "draft";
    memory().dates[key] = { span, days, passes };
    if (eventId && memory().dates.draft) {
      delete memory().dates.draft;
    }
    return { path, notice: "saved" };
  }
  return null;
}

export function adoptDraftDates(eventId: string) {
  const store = memory();
  const draft = store.dates.draft;
  if (!draft || store.dates[eventId]) return;
  store.dates[eventId] = draft;
  delete store.dates.draft;
}

export async function saveSetupRemote(action: string, form: FormData, role: SetupRole): Promise<SetupResult | null> {
  const eventId = String(form.get("eventId") ?? "");
  if (action === "guest-list") {
    const path = `${eventPath(form, "guests")}?add=1`;
    if (role !== "owner") return { path, notice: "owner_only_guest" };
    const name = clip(String(form.get("name") ?? ""), 80);
    const channel = channelOf(form.get("channel"));
    const contact = storedContact(channel, String(form.get("contact") ?? ""));
    if (!eventId || !name || !contact) return { path, notice: "needs_fix" };
    const supabase = await createClient();
    const { error } = await supabase.from("guest_list_requests").insert({
      event_id: eventId,
      holder_name: name,
      channel,
      contact,
      status: "recorded",
    });
    return { path: error ? path : eventPath(form, "guests"), notice: remoteNotice(error, "guest_recorded", "owner_only_guest") };
  }
  if (action === "host-invite") {
    const path = `${eventPath(form, "hosts")}?add=1`;
    if (role !== "owner") return { path, notice: "owner_only_host" };
    const channel = channelOf(form.get("channel"));
    const contact = storedContact(channel, String(form.get("contact") ?? ""));
    if (!eventId || !contact) return { path, notice: "needs_fix" };
    const supabase = await createClient();
    const { error } = await supabase.from("host_invites").insert({
      event_id: eventId,
      channel,
      contact,
      role: hostRoleOf(form.get("role")),
      status: "recorded",
    });
    return { path: error ? path : eventPath(form, "hosts"), notice: remoteNotice(error, "host_recorded", "owner_only_host") };
  }
  if (action === "lineup") {
    const path = eventPath(form, "lineup");
    const artists = parseArtists(form);
    const ageRaw = String(form.get("age") ?? "");
    const age = ageRaw ? parseAge(ageRaw) : null;
    if (!eventId || !artists || (ageRaw && !age)) return { path, notice: "needs_fix" };
    const supabase = await createClient();
    const { error } = await supabase.rpc("save_lineup_and_notes", {
      p_event_id: eventId,
      p_artists: artists,
      p_age: asSqlRpcOptional(age ?? null),
      p_dress: clip(String(form.get("dress") ?? ""), 80),
      p_doors: clip(String(form.get("doors") ?? ""), 80),
      p_reentry: form.get("reentry") === "on",
      p_parking: clip(String(form.get("parking") ?? ""), 160),
      p_access: clip(String(form.get("access") ?? ""), 160),
    });
    return { path, notice: remoteNotice(error, "saved", "setup_unavailable") };
  }
  if (action === "event-days") {
    const path = eventId ? eventPath(form, "dates") : "/organizer/events/new/dates";
    if (!eventId) return { path, notice: "dates_need_event" };
    if (role !== "owner") return { path, notice: "owner_only_dates" };
    const days = parseDays(form);
    const passes = parsePasses(form);
    if (!days || !passes) return { path, notice: days ? "needs_fix" : "day_limit" };
    const supabase = await createClient();
    const { error } = await supabase.rpc("save_event_days", {
      p_event_id: eventId,
      p_span: form.get("span") === "one" ? "one" : "several",
      p_days: days,
      p_passes: passes.map((pass) => ({
        name: pass.name,
        cover: pass.cover,
        pricePesewas: pass.pricePesewas,
        left: pass.left,
      })),
    });
    return { path, notice: remoteNotice(error, "saved", "owner_only_dates") };
  }
  return null;
}
