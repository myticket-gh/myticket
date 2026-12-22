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
  if (isLocalPreview()) redirect("/admin/rules?done=unavailable");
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
  const action = String(form.get("action") ?? "");
  const reason = String(form.get("reason") ?? "");
  const call =
    action === "pause"
      ? supabase.rpc("set_global_payout_pause", { p_paused: true, p_reason: reason })
      : action === "unpause"
        ? supabase.rpc("set_global_payout_pause", { p_paused: false, p_reason: reason })
        : action === "release_on"
          ? supabase.rpc("set_payout_release_enabled", { p_enabled: true, p_reason: reason })
          : action === "release_off"
            ? supabase.rpc("set_payout_release_enabled", { p_enabled: false, p_reason: reason })
            : action === "limit_auto_on"
              ? supabase.rpc("set_limit_auto_approve_enabled", { p_enabled: true, p_reason: reason })
              : action === "limit_auto_off"
                ? supabase.rpc("set_limit_auto_approve_enabled", { p_enabled: false, p_reason: reason })
                : null;
  if (!call) redirect("/admin/rules?done=failed");
  const { data, error } = await call;
  const result = data && typeof data === "object" ? (data as { ok?: boolean; error?: string }) : null;
  if (error || !result?.ok) {
    const code = result?.error;
    const done = code === "reason_required" || code === "mfa_required" || code === "forbidden" ? code : "failed";
    redirect(`/admin/rules?done=${done}`);
  }
  redirect("/admin/rules?done=saved");
}
