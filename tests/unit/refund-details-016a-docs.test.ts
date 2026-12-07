import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const decisions = readFileSync("docs/DECISIONS.md", "utf8");
const spec = readFileSync("docs/SPEC.md", "utf8");

function row(id: string): string {
  return decisions.split("\n").find((line) => line.startsWith(`| ${id} |`)) ?? "";
}

describe("016a docs", () => {
  it("locks five D-192 link rules on 2026-12-07 and leaves the rest proposed", () => {
    const line = row("D-192");
    const cells = line.split("|").map((cell) => cell.trim());
    expect(cells[1]).toBe("D-192");
    expect(cells[3]).toMatch(/Locked by the owner on 2026-12-07/);
    expect(cells[2]).toMatch(/Locked by the owner on 2026-12-07/);
    expect(cells[2]).not.toMatch(/Proposed only, until the owner decides them/);
    const proposed = cells[2].split("Still proposed:")[1] ?? "";
    expect(proposed.length).toBeGreaterThan(0);
    expect(proposed).toMatch(/organizer_held/);
    expect(proposed).toMatch(/26 hours/);
    expect(proposed).toMatch(/My Ticket revenue available/);
    expect(proposed).toMatch(/128 random bits/);
    expect(cells[2]).toMatch(/Three failed checks, at least 10 minutes apart/);
    expect(proposed).not.toMatch(/10 minutes/);
    expect(proposed).not.toMatch(/one live link/);
    expect(proposed).not.toMatch(/7 days/);
    const locked = cells[2].split("Still proposed:")[0] ?? "";
    expect(locked).toMatch(/one live link/);
    expect(locked).toMatch(/7 days/);
    expect(locked).toMatch(/5 bad/);
    expect(locked).toMatch(/order name/);
    expect(locked).toMatch(/needs_attention/);
    expect(locked).toMatch(/no money/);
  });

  it("records D-193 as locked for the dedicated sender", () => {
    const line = row("D-193");
    expect(line.length).toBeGreaterThan(0);
    expect(line).toMatch(/REFUND_DETAILS_SEND_ENABLED/);
    expect(line).toMatch(/Locked \(owner 2026-12-07\)/);
    expect(line).toMatch(/Proposed, including the switch name/);
  });

  it("stops calling the link rules proposed D-192 and names the 016a sender", () => {
    expect(spec).not.toMatch(/015b \(proposed D-192\)/);
    expect(spec).toMatch(/locked D-192/);
    expect(spec).toMatch(/016a/);
    expect(spec).toMatch(/dedicated sender/);
  });
});
