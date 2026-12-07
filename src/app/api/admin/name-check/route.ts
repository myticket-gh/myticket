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
  const index = String(form.get("organiser_index") ?? "");
  const organizer = /^\d+$/.test(index) ? String(form.get(`organiser_${index}`) ?? "").trim() : "";
  const reason = String(form.get("reason") ?? "");
  const match = String(form.get("name_matches") ?? "");
  if (!organizer || (match !== "yes" && match !== "no")) redirect("/admin/payouts?done=failed");
  const { data, error } = await supabase.rpc("record_organizer_name_check", {
    p_organizer_id: organizer,
    p_name_matches: match === "yes",
    p_reason: reason,
  });
  const result = data && typeof data === "object" && !Array.isArray(data) ? (data as { ok?: boolean; error?: string }) : null;
  if (error || result?.ok !== true) {
    const code = result?.error;
    const done =
      code === "reason_required" || code === "mfa_required" || code === "forbidden" || code === "name_required"
        ? code
        : "failed";
    redirect(`/admin/payouts?done=${done}`);
  }
  redirect("/admin/payouts?done=name_checked");
}
