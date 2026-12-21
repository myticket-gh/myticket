import { describe, expect, it } from "vitest";

import { ADMIN_FRAME_IDS, adminScreenFromFrame, isAdminFrame } from "@/lib/admin/model";
import { isAdminMfaExemptPath } from "@/lib/auth/admin-mfa";

describe("admin screens", () => {
  it("maps all 22 approved admin frames", () => {
    expect(ADMIN_FRAME_IDS).toHaveLength(22);
    for (const id of ADMIN_FRAME_IDS) {
      expect(isAdminFrame(id)).toBe(true);
      expect(adminScreenFromFrame(id)).toBeTruthy();
    }
    expect(adminScreenFromFrame("ad1")).toBe("sign-in");
    expect(adminScreenFromFrame("ad13-dt")).toBe("featured-review");
    expect(adminScreenFromFrame("ad15")).toBe("debts");
  });

  it("lets the owner sign-in page skip the MFA redirect", () => {
    expect(isAdminMfaExemptPath("/admin/sign-in")).toBe(true);
    expect(isAdminMfaExemptPath("/admin/verifications")).toBe(false);
  });
});
