import { describe, expect, it } from "vitest";

import { ADMIN_OPS_FRAME_IDS, adminOpsScreenFromFrame, isAdminOpsFrame } from "@/lib/admin/ops-frames";

describe("admin ops screens", () => {
  it("maps all 16 remaining admin frames", () => {
    expect(ADMIN_OPS_FRAME_IDS).toHaveLength(16);
    for (const id of ADMIN_OPS_FRAME_IDS) {
      expect(isAdminOpsFrame(id)).toBe(true);
      expect(adminOpsScreenFromFrame(id)).toBeTruthy();
    }
    expect(adminOpsScreenFromFrame("ad1b")).toBe("mfa-passkey");
    expect(adminOpsScreenFromFrame("ad14-dt")).toBe("rules");
    expect(adminOpsScreenFromFrame("ad8")).toBe("limits");
  });
});
