import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function decision(id: string): string {
  const text = readFileSync("docs/DECISIONS.md", "utf8");
  return text.split("\n").find((line) => line.startsWith(`| ${id} |`)) ?? "";
}

const spec = readFileSync("docs/SPEC.md", "utf8");

describe("016b decision wording", () => {
  it("adds locked D-194 and narrows D-127 and D-173", () => {
    const d194 = decision("D-194");
    expect(d194).toContain("Locked (owner 2026-12-07)");
    expect(d194).toContain("off by default");
    expect(d194).toContain("GH¢10,000");
    expect(decision("D-127")).toContain("Narrowed by D-194");
    expect(decision("D-127")).not.toContain("until slice 014");
    expect(decision("D-173")).toContain("Narrowed by D-194");
    expect(decision("D-173")).not.toContain("There is no auto-approval");
    expect(decision("D-173")).not.toContain("waits for slice 014");
  });

  it("fixes only the stale details-link sentence in D-180", () => {
    const d180 = decision("D-180");
    expect(d180).toContain("015b and 016a");
    expect(d180).not.toContain("stays in slice 014");
    expect(d180).toContain("Moving an event date uses the same email code as cancel");
  });

  it("leaves the disputes meaning of slice 014 alone", () => {
    expect(decision("D-176")).toContain(
      "Re-test the clean-event rule when slice 014 stores disputes",
    );
    const sales = readFileSync("tests/unit/sales-limits-db.test.ts", "utf8");
    expect(sales).toContain("ignores disputes until slices 011 and 014");
    const applied = readFileSync("supabase/migrations/20251202150000_slice4_sales_limits.sql", "utf8");
    expect(applied).toContain("Re-test in 011 and 014");
  });

  it("updates SPEC 6.2 and 2.8 without dropping the one-working-day answer", () => {
    expect(spec).not.toContain("no auto-approval until slice 014");
    expect(spec).toContain("off by default until the owner switches the rule on");
    expect(spec).toContain("1 working day");
    expect(spec).toContain("D-194");
  });

  it("adds one new migration after the refund-details sender and does not copy 016a", () => {
    const files = readdirSync("supabase/migrations")
      .filter((name) => name.endsWith(".sql"))
      .sort();
    expect(files.filter((name) => name > "20251204200000_refund_details_sender.sql")).toContain(
      "20251204210000_limit_auto_approval.sql",
    );
    expect(files.filter((name) => name.includes("refund_details_sender"))).toEqual([
      "20251204200000_refund_details_sender.sql",
    ]);
    const sender = readFileSync("supabase/migrations/20251204190000_refund_details_link_balance.sql", "utf8");
    expect(sender).toContain("not like 'refund_details%'");
  });
});
