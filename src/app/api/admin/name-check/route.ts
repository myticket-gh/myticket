import { NextResponse } from "next/server";
import { redirect } from "next/navigation";

import { canAccessAdmin, parseAdminAllowlistEmails } from "@/lib/auth/admin-access";
import { adminMfaRedirectPath, needsAdminAal2 } from "@/lib/auth/admin-mfa";
import { queryIsPlatformAdminDb } from "@/lib/auth/platform-admin-db";
import { isLocalPreview } from "@/lib/checkout/memory";
import {
  readCfAccessConfigFromEnv,
  verifyCloudflareAccessJwt,
} from "@/lib/cloudflare-access/verify-access-jwt";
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
  const cfConfig = readCfAccessConfigFromEnv();
  if (cfConfig) {
    const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!jwt || !(await verifyCloudflareAccessJwt(jwt, cfConfig))) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
  }
  const { data: userData } = await supabase.auth.getUser();
  const email = userData.user?.email;
  const isPlatformAdminDb = userData.user
    ? await queryIsPlatformAdminDb((fn) => supabase.rpc(fn))
    : false;
  if (
    !canAccessAdmin({
      userEmail: email,
      allowlistEmails: parseAdminAllowlistEmails(process.env.ADMIN_ALLOWLIST_EMAILS),
      isPlatformAdminDb,
    })
  ) {
    return NextResponse.json({ error: email ? "forbidden" : "unauthorized" }, { status: email ? 403 : 401 });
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
