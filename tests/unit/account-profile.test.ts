import { describe, expect, it } from "vitest";

import { allInPesewas, blockedWhen, cleanDisplayName, savedWhen } from "@/lib/account/model";

describe("account profile", () => {
  it("keeps a display name between 2 and 80 characters", () => {
    expect(cleanDisplayName("  Ama   Mensah ")).toBe("Ama Mensah");
    expect(cleanDisplayName("A")).toBeNull();
    expect(cleanDisplayName("  ")).toBeNull();
    expect(cleanDisplayName("A".repeat(81))).toBeNull();
  });

  it("formats saved dates in Accra", () => {
    expect(savedWhen("2026-12-19T18:00:00.000Z")).toBe("SAT 19 DEC");
    expect(blockedWhen("2026-11-12T08:00:00.000Z", "report")).toBe("Blocked 12 Nov from a report");
  });

  it("prices a GH¢250 ticket with the all-in buyer total", () => {
    expect(allInPesewas(25000, 1)).toBe(27180);
  });
});
