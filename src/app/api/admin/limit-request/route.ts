import { redirect } from "next/navigation";

import { adminMfaRedirectPath, needsAdminAal2 } from "@/lib/auth/admin-mfa";
import { isLocalPreview } from "@/lib/checkout/memory";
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
  }
  await decideLimitRequest(form);
}
