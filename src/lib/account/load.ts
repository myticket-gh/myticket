import { isPastOrder, readBuyerOrder } from "@/lib/tickets/my-tickets";
import type { Appearance } from "@/lib/ui/appearance";
import { isAppearance } from "@/lib/ui/appearance";
import { createClient, hasAuthCookie } from "@/lib/supabase/server";

import {
  blockedWhen,
  maskWhatsapp,
  nameInitial,
  savedCardFromRow,
  type BlockedRow,
  type MenuModel,
  type SavedCard,
  type SavedRow,
  type SettingsPerson,
} from "./model";

type ProfileRow = {
  display_name?: string | null;
  phone?: string | null;
  role?: string | null;
  appearance?: string | null;
  email_reminders?: boolean | null;
  whatsapp_reminders?: boolean | null;
  daily_sales_email?: boolean | null;
};

export type AccountLoad = {
  email: string;
  person: SettingsPerson;
  saved: SavedCard[];
  savedError: boolean;
  blocked: BlockedRow[];
  blockedError: boolean;
  menu: MenuModel;
};

export type NavAccount = {
  signedIn: boolean;
  name: string;
};

const EMPTY_PERSON: SettingsPerson = {
  name: "",
  email: "",
  phone: "",
  organiser: false,
  appearance: "system",
  systemNow: "device",
  emailReminders: true,
  whatsappReminders: true,
  dailySalesEmail: true,
  blockedCount: 0,
  googleConnected: false,
  passkeyName: null,
  passkeyOn: false,
  whatsappMasked: "",
  passwordLabel: null,
};

/** Lightweight nav-only account lookup for public pages like /. Zero network calls when signed out. */
export async function loadNavAccount(): Promise<NavAccount> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { signedIn: false, name: "" };
  }
  if (!(await hasAuthCookie())) {
    return { signedIn: false, name: "" };
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return { signedIn: false, name: "" };
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("user_id", user.id)
      .maybeSingle();
    const name = profile?.display_name?.trim() || user.email || "My Ticket";
    return { signedIn: true, name };
  } catch {
    return { signedIn: false, name: "" };
  }
}

export async function loadAccount(): Promise<AccountLoad | "signin"> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return "signin";
  if (!(await hasAuthCookie())) return "signin";
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return "signin";

    const [profile, saved, blocked, upcoming] = await Promise.all([
      readProfile(supabase, user.id),
      readSaved(supabase),
      readBlocked(supabase),
      readUpcomingCount(supabase),
    ]);

    const email = user.email ?? "";
    const name = profile?.display_name?.trim() || email || "My Ticket";
    const phone = profile?.phone?.trim() ?? "";
    const appearance: Appearance = isAppearance(profile?.appearance) ? profile.appearance : "system";
    const organiser = profile?.role === "organiser" || profile?.role === "admin";

    const person: SettingsPerson = {
      ...EMPTY_PERSON,
      name,
      email,
      phone,
      organiser,
      appearance,
      emailReminders: profile?.email_reminders !== false,
      whatsappReminders: profile?.whatsapp_reminders !== false,
      dailySalesEmail: profile?.daily_sales_email !== false,
      blockedCount: blocked.error ? 0 : blocked.rows.length,
      googleConnected: (user.identities ?? []).some((item) => item.provider === "google"),
      whatsappMasked: phone ? maskWhatsapp(phone) : "",
    };

    return {
      email,
      person,
      saved: saved.rows,
      savedError: saved.error,
      blocked: blocked.rows,
      blockedError: blocked.error,
      menu: {
        name,
        email,
        phone,
        upcomingLabel: upcoming == null ? null : upcoming === 1 ? "1 upcoming" : `${upcoming} upcoming`,
        savedCount: saved.error ? null : String(saved.rows.length),
      },
    };
  } catch {
    return "signin";
  }
}

async function readProfile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<ProfileRow | null> {
  const full = await supabase
    .from("profiles")
    .select("display_name, phone, role, appearance, email_reminders, whatsapp_reminders, daily_sales_email")
    .eq("user_id", userId)
    .maybeSingle();
  if (!full.error) return (full.data as ProfileRow | null) ?? null;
  const basic = await supabase
    .from("profiles")
    .select("display_name, phone, role, appearance")
    .eq("user_id", userId)
    .maybeSingle();
  if (basic.error) return null;
  return (basic.data as ProfileRow | null) ?? null;
}

async function readSaved(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ rows: SavedCard[]; error: boolean }> {
  const { data, error } = await supabase.rpc("list_saved_events");
  if (error || !Array.isArray(data)) return { rows: [], error: true };
  const rows: SavedCard[] = [];
  for (const item of data) {
    const card = savedCardFromRow(item as SavedRow);
    if (card) rows.push(card);
  }
  return { rows, error: false };
}

async function readBlocked(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ rows: BlockedRow[]; error: boolean }> {
  const { data, error } = await supabase.rpc("list_blocked_organisers");
  if (error || !Array.isArray(data)) return { rows: [], error: true };
  const rows: BlockedRow[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = item as { organizer_id?: string; name?: string; source?: string; blocked_at?: string };
    const id = row.organizer_id ?? "";
    const name = row.name ?? "";
    if (!id || !name) continue;
    rows.push({
      id,
      name,
      initial: nameInitial(name),
      detail: blockedWhen(row.blocked_at ?? "", row.source ?? ""),
    });
  }
  return { rows, error: false };
}

async function readUpcomingCount(supabase: Awaited<ReturnType<typeof createClient>>): Promise<number | null> {
  const { data, error } = await supabase.rpc("buyer_my_tickets");
  if (error || !Array.isArray(data)) return null;
  const now = Date.now();
  let count = 0;
  for (const item of data) {
    const row = readBuyerOrder(item);
    if (row && !isPastOrder(row, now)) count += 1;
  }
  return count;
}
