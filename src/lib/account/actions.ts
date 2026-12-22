"use server";

import { cleanDisplayName } from "@/lib/account/model";
import type { Appearance } from "@/lib/ui/appearance";
import { isAppearance } from "@/lib/ui/appearance";
import { createClient } from "@/lib/supabase/server";

export type AccountActionResult = { ok: true } | { ok: false; error: string };

async function signedInClient() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { client: null, error: "unconfigured" as const };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { client: null, error: "signed_out" as const };
  return { client: supabase, error: null, userId: data.user.id };
}

export async function saveDisplayName(input: string): Promise<AccountActionResult> {
  const name = cleanDisplayName(input);
  if (!name) return { ok: false, error: "name" };
  const session = await signedInClient();
  if (!session.client || !session.userId) return { ok: false, error: session.error ?? "signed_out" };
  const { error } = await session.client.from("profiles").update({ display_name: name }).eq("user_id", session.userId);
  if (error) return { ok: false, error: "save" };
  return { ok: true };
}

export async function saveAccountAppearance(value: string): Promise<AccountActionResult> {
  if (!isAppearance(value)) return { ok: false, error: "bad_appearance" };
  const session = await signedInClient();
  if (!session.client) return { ok: false, error: session.error ?? "signed_out" };
  const { data, error } = await session.client.rpc("set_account_appearance", { p_appearance: value satisfies Appearance });
  if (error) return { ok: false, error: "save" };
  const row = data as { ok?: boolean; error?: string } | null;
  if (!row?.ok) return { ok: false, error: row?.error ?? "save" };
  return { ok: true };
}

export async function saveReminderPrefs(input: {
  email: boolean;
  whatsapp: boolean;
  dailySales: boolean;
}): Promise<AccountActionResult> {
  const session = await signedInClient();
  if (!session.client) return { ok: false, error: session.error ?? "signed_out" };
  const { data, error } = await session.client.rpc("set_reminder_prefs", {
    p_email: input.email,
    p_whatsapp: input.whatsapp,
    p_daily_sales: input.dailySales,
  });
  if (error) return { ok: false, error: "save" };
  const row = data as { ok?: boolean; error?: string } | null;
  if (!row?.ok) return { ok: false, error: row?.error ?? "save" };
  return { ok: true };
}

export async function saveSavedEvent(eventId: string, saved: boolean): Promise<AccountActionResult> {
  const session = await signedInClient();
  if (!session.client) return { ok: false, error: session.error ?? "signed_out" };
  const { data, error } = await session.client.rpc("set_saved_event", { p_event_id: eventId, p_saved: saved });
  if (error) return { ok: false, error: "save" };
  const row = data as { ok?: boolean; error?: string } | null;
  if (!row?.ok) return { ok: false, error: row?.error ?? "save" };
  return { ok: true };
}

export async function unblockOrganiser(organizerId: string): Promise<AccountActionResult> {
  const session = await signedInClient();
  if (!session.client) return { ok: false, error: session.error ?? "signed_out" };
  const { data, error } = await session.client.rpc("unblock_organiser", { p_organizer_id: organizerId });
  if (error) return { ok: false, error: "save" };
  const row = data as { ok?: boolean; error?: string } | null;
  if (!row?.ok) return { ok: false, error: row?.error ?? "save" };
  return { ok: true };
}

export async function submitFeedback(input: { topic: string; message: string }): Promise<AccountActionResult> {
  const topic = input.topic === "idea" || input.topic === "broke" || input.topic === "other" ? input.topic : "";
  if (!topic) return { ok: false, error: "topic" };
  const message = input.message.trim();
  if (!message) return { ok: false, error: "empty" };
  const session = await signedInClient();
  if (!session.client) return { ok: false, error: session.error ?? "signed_out" };
  const { data, error } = await session.client.rpc("submit_feedback", {
    p_topic: topic,
    p_message: message,
    p_screenshot_path: undefined,
  });
  if (error) return { ok: false, error: "save" };
  const row = data as { ok?: boolean; error?: string } | null;
  if (!row?.ok) return { ok: false, error: row?.error ?? "save" };
  return { ok: true };
}
