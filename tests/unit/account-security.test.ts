import { describe, expect, it } from "vitest";

import { explainSecurityError } from "../../src/lib/account/security-copy";
import { isAccountSecurityFrame, LIVE_ROUTES, SECURITY_FRAMES } from "../../src/lib/account/security-frames";

describe("account security frames", () => {
  it("keeps the 17 frame ids and the live routes that 063a does not own", () => {
    expect(SECURITY_FRAMES).toHaveLength(17);
    expect(isAccountSecurityFrame("ph1")).toBe(true);
    expect(isAccountSecurityFrame("ph1-dt")).toBe(false);
    expect(isAccountSecurityFrame("settings")).toBe(false);
    expect(LIVE_ROUTES.ph4).toBe("/account/phone/done");
    expect(LIVE_ROUTES.ec3).toBe("/account/email/done");
    expect(LIVE_ROUTES.a9r).toBe("/account/remove");
    expect(LIVE_ROUTES.ec4).toBe("/account/secure/[token]");
    expect(LIVE_ROUTES.da1).toBe("/account/delete");
  });

  it("does not claim a message was delivered", () => {
    expect(explainSecurityError("too_soon")).toContain("Wait");
    expect(explainSecurityError("bad_code", 2)).toContain("2 tries left");
    expect(explainSecurityError("organiser_owner")).toContain("organiser page");
    expect(explainSecurityError("step_up_required")).toContain("does not skip");
  });
});
