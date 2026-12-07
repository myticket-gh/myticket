import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function decision(id: string): string {
  const text = readFileSync("docs/DECISIONS.md", "utf8");
  return text.split("\n").find((line) => line.startsWith(`| ${id} |`)) ?? "";
}

describe("018 report payout pause docs", () => {
  it("locks D-196 on 2026-12-07 for the 20-in-24-hours pause, owner lift, and no switch", () => {
    const d196 = decision("D-196");
    expect(d196).toContain("Locked (owner 2026-12-07)");
    expect(d196).toContain("20 reports");
    expect(d196).toContain("rolling 24 hours");
    expect(d196).toContain("aal2");
    expect(d196).toContain("no on/off switch");
    expect(d196).toContain("D-133");
    expect(d196).toContain("D-188");
    expect(d196).toContain("A lift holds until a new 20th report in a rolling 24 hours");
    expect(d196.toLowerCase()).not.toContain("proposed");
  });

  it("drops only the stale D-194 sentence and keeps the D-195 pointer", () => {
    const d194 = decision("D-194");
    expect(d194).toContain("D-194");
    expect(d194).toContain("D-195");
    expect(d194).toContain("Locked (owner 2026-12-07)");
    expect(d194).not.toContain("A later mapping for either check needs a new decision.");
  });

  it("cross-references D-196 from D-133, D-188, and D-195", () => {
    expect(decision("D-133")).toContain("D-196");
    expect(decision("D-188")).toContain("D-196");
    expect(decision("D-195")).toContain("D-196");
  });
});
