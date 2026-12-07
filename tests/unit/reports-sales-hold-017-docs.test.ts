import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function decision(id: string): string {
  const text = readFileSync("docs/DECISIONS.md", "utf8");
  return text.split("\n").find((line) => line.startsWith(`| ${id} |`)) ?? "";
}

const spec = readFileSync("docs/SPEC.md", "utf8");

describe("017 reports and sales holds docs", () => {
  it("locks D-195 on 2026-12-07 and locks D-193 as built", () => {
    const d195 = decision("D-195");
    expect(d195).toContain("Locked (owner 2026-12-07)");
    expect(d195).toContain("sales hold");
    expect(d195).toContain("limit_auto_approve_enabled");
    expect(d195).not.toContain("Proposed");
    const d193 = decision("D-193");
    expect(d193).toContain("Locked (owner 2026-12-07)");
    expect(d193).toContain("REFUND_DETAILS_SEND_ENABLED");
  });

  it("keeps D-194 and points the report and sales-hold mapping at D-195", () => {
    const d194 = decision("D-194");
    expect(d194).toContain("Locked (owner 2026-12-07)");
    expect(d194).toContain("D-195");
    expect(d194).toContain("off by default");
    expect(d194).not.toContain("has no organiser or open-state columns");
    expect(d194).not.toContain("those two checks fail closed");
    expect(decision("D-129")).not.toContain("built in this slice");
    expect(decision("D-129")).toContain("D-129");
  });

  it("does not describe D-129 thresholds or automatic limit approval as already running", () => {
    expect(spec).toContain("D-195");
    expect(spec).toContain("off by default");
    expect(spec).not.toContain("automatic report thresholds are running");
    expect(spec).not.toContain("automatic limit approval is now live");
    const sectionStart = spec.indexOf("### 3.4 Admin");
    const section = spec.slice(sectionStart, spec.indexOf("## 4. MVP scope", sectionStart));
    expect(section).toContain("D-195");
    expect(section).toContain("D-129");
  });
});
