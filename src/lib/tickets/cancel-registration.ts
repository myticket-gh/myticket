"use server";

import { redirect } from "next/navigation";

import { isLocalPreview } from "@/lib/checkout/memory";
import { createClient } from "@/lib/supabase/server";

export async function cancelFreeRegistration(formData: FormData): Promise<void> {
  const reference = String(formData.get("reference") ?? "");
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(reference)) redirect("/tickets");
  const again = `/c/${encodeURIComponent(reference)}/ticket?cancel=1&error=1`;
  if (isLocalPreview()) redirect("/tickets/past");

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(`/c/${reference}/ticket?cancel=1`)}`);
  }
  const { data, error } = await supabase.rpc("cancel_free_registration", { p_reference: reference });
  const ok = !error && data && typeof data === "object" && (data as { ok?: boolean }).ok === true;
  redirect(ok ? "/tickets/past" : again);
}
