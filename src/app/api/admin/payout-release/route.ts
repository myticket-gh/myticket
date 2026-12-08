import { NextResponse } from "next/server";
import { redirect } from "next/navigation";

import { adminMfaRedirectPath, needsAdminAal2 } from "@/lib/auth/admin-mfa";
import { readPaystackSecret } from "@/lib/env/myticket";
import { isLocalPreview } from "@/lib/checkout/memory";
import { sendScheduledPayouts } from "@/lib/payments/send-transfers";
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
  const { data, error } = await supabase.rpc("admin_payout_snapshot");
  const snapshot =
    data && typeof data === "object" && !Array.isArray(data) ? (data as { ok?: boolean }) : null;
  if (error || snapshot?.ok !== true) redirect("/admin/payouts?done=forbidden");
  const form = await request.formData();
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason) redirect("/admin/payouts?done=reason_required");
  const { data: noted, error: noteError } = await supabase.rpc("note_manual_payout_release", {
    p_reason: reason,
  });
  const note =
    noted && typeof noted === "object" && !Array.isArray(noted)
      ? (noted as { ok?: boolean; error?: string })
      : null;
  if (noteError || note?.ok !== true) {
    const done = note?.error === "reason_required" ? "reason_required" : "forbidden";
    redirect(`/admin/payouts?done=${done}`);
  }
  if (readPaystackSecret().state === "missing") {
    return NextResponse.json({ error: "config_missing" }, { status: 503 });
  }
  const result = await sendScheduledPayouts();
  redirect(result.sent > 0 ? "/admin/payouts?done=sent" : "/admin/payouts?done=none");
}
