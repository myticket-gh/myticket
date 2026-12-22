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
  if (isLocalPreview()) redirect("/admin/sales-holds?done=unavailable");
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
  const organizerId = String(form.get("organizer_id") ?? "").trim();
  const eventId = String(form.get("event_id") ?? "").trim();
  const lifting = action === "lift_organiser" || action === "lift_event";
  const setting = action === "set_organiser" || action === "set_event";
  if (!lifting && !setting) redirect("/admin/sales-holds?done=failed");
  const organizer = action.endsWith("organiser") ? organizerId || null : null;
  const event = action.endsWith("event") ? eventId || null : null;
  const { data, error } = await supabase.rpc(lifting ? "lift_sales_hold" : "set_sales_hold", {
    p_organizer_id: organizer as string,
    p_event_id: event as string,
    p_reason: reason,
  });
  const result = data && typeof data === "object" ? (data as { ok?: boolean; error?: string }) : null;
  if (error || !result?.ok) {
    const code = result?.error;
    const done = code === "reason_required" || code === "mfa_required" || code === "forbidden" ? code : "failed";
    redirect(`/admin/sales-holds?done=${done}`);
  }
  redirect("/admin/sales-holds?done=saved");
}
