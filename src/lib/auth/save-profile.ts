"use server";

import { ghanaMobile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export type SaveProfileResult =
  | { ok: true; phone: string }
  | { ok: false; error: "name" | "phone" | "signed_out" | "unconfigured" | "save" };

/**
 * Saves the signed-in buyer's display name and phone on profiles.
 * The phone is stored as typed after validation. It is not marked verified:
 * there is no WhatsApp code service in this batch.
 */
export async function saveBuyerProfile(input: { displayName: string; phone: string }): Promise<SaveProfileResult> {
  const name = input.displayName.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return { ok: false, error: "name" };
  const phone = ghanaMobile(input.phone);
  if (!phone) return { ok: false, error: "phone" };
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { ok: false, error: "unconfigured" };
  }

  const supabase = await createClient();
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) return { ok: false, error: "signed_out" };

  const { error } = await supabase.from("profiles").update({ display_name: name, phone }).eq("user_id", data.user.id);
  if (error) return { ok: false, error: "save" };
  return { ok: true, phone };
}
