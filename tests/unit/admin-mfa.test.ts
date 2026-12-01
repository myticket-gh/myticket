import { describe, expect, it } from "vitest";

import {
  ADMIN_MFA_ENROLL_PATH,
  ADMIN_MFA_VERIFY_PATH,
  adminMfaRedirectPath,
  isAdminMfaExemptPath,
  needsAdminAal2,
} from "@/lib/auth/admin-mfa";

describe("admin MFA paths", () => {
  it("exempts enrol and verify routes", () => {
    expect(isAdminMfaExemptPath(ADMIN_MFA_ENROLL_PATH)).toBe(true);
    expect(isAdminMfaExemptPath(ADMIN_MFA_VERIFY_PATH)).toBe(true);
    expect(isAdminMfaExemptPath("/admin")).toBe(false);
  });

  it("routes to verify when a verified TOTP factor exists", () => {
    expect(adminMfaRedirectPath(0)).toBe(ADMIN_MFA_ENROLL_PATH);
    expect(adminMfaRedirectPath(1)).toBe(ADMIN_MFA_VERIFY_PATH);
  });

  it("requires aal2 for protected admin pages", () => {
    expect(needsAdminAal2("aal1")).toBe(true);
    expect(needsAdminAal2("aal2")).toBe(false);
    expect(needsAdminAal2(null)).toBe(true);
  });
});