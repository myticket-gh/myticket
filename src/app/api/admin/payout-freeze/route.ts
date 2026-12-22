import { redirect } from "next/navigation";

import { adminMfaRedirectPath, needsAdminAal2 } from "@/lib/auth/admin-mfa";
import { isLocalPreview } from "@/lib/checkout/memory";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (isLocalPreview()) redirect("/admin/payouts?done=unavailable");
  const supabase = await createClient();
  const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError || needsAdminAal2(aal?.currentLevel)) {
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    const verified = factorsError
      ? 0
      : (factors?.totp ?? []).filter((factor) => factor.status === "verified").length;
    redirect(adminMfaRedirectPath(verified));
  }
  const form = await request.formData();
  const action = String(form.get("action") ?? "");
  const organizer = String(form.get("organizer_id") ?? "").trim();
  const event = String(form.get("event_id") ?? "").trim();
  const reason = String(form.get("reason") ?? "");
  if (action !== "freeze" && action !== "unfreeze") redirect("/admin/payouts?done=failed");
  if (!organizer) redirect("/admin/payouts?done=failed");
  const { data, error } = await supabase.rpc(action === "freeze" ? "freeze_payouts" : "unfreeze_payouts", {
    p_organizer_id: organizer,
    p_event_id: (event || null) as string,
    p_reason: reason,
  });
  const result = data && typeof data === "object" && !Array.isArray(data) ? (data as { ok?: boolean; error?: string }) : null;
  if (error || result?.ok !== true) {
    const code = result?.error;
    const done = code === "reason_required" || code === "mfa_required" || code === "forbidden" ? code : "failed";
    redirect(`/admin/payouts?done=${done}`);
  }
  redirect(action === "freeze" ? "/admin/payouts?done=frozen" : "/admin/payouts?done=unfrozen");
}
