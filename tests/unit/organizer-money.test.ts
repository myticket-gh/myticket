import { describe, expect, it } from "vitest";

import { formatHeldRelease, maskMomo } from "@/lib/organizer/money";

describe("organizer money copy", () => {
  it("masks MoMo numbers for statements", () => {
    expect(maskMomo("0244000142")).toBe("••• 0142");
  });

  it("describes release relative to event end", () => {
    const label = formatHeldRelease("2027-03-20T23:00:00.000Z");
    expect(label).toMatch(/^Paid \w{3}/);
    expect(label).toMatch(/if nothing is open/);
  });
});