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
import { decideLimitRequest } from "@/lib/sales/limits";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const form = await request.formData();
  if (!isLocalPreview()) {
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
  }
  await decideLimitRequest(form);
}
