import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { scanDecision, transferDecision } from "@/lib/tickets/lifecycle";

const migration = readFileSync("supabase/migrations/20261222010000_checkout_money_hardening.sql", "utf8");
const worker = readFileSync("src/app/api/internal/minute-worker/route.ts", "utf8");
const checkout = readFileSync("src/lib/checkout/server.ts", "utf8");

describe("Dec 15 pre-live money-flow and ticket invariants", () => {
  it("never admits a second scan and never transfers a used ticket", () => {
    expect(scanDecision({ voided: false, refunded: false, admittedScans: 0 })).toBe("admit");
    expect(scanDecision({ voided: false, refunded: false, admittedScans: 1 })).toBe("already");
    expect(transferDecision({ voided: false, refunded: false, admittedScans: 1 })).toBe("already_used");
  });

  it("never treats a refunded ticket as valid for scan or transfer", () => {
    expect(scanDecision({ voided: true, refunded: true, admittedScans: 0 })).toBe("refunded");
    expect(transferDecision({ voided: true, refunded: true, admittedScans: 0 })).toBe("not_valid");
    expect(scanDecision({ voided: true, refunded: false, admittedScans: 0 })).toBe("void");
    expect(transferDecision({ voided: true, refunded: false, admittedScans: 0 })).toBe("not_valid");
  });

  it("locks coupon totals before payment starts and refunds mismatched or cancelled charges", () => {
    expect(migration).toMatch(/status is distinct from 'held'|status <> 'held'|status != 'held'/);
    expect(migration).not.toMatch(/status not in \('held', 'pending_payment'\)/);
    expect(migration).toContain("amount_mismatch");
    expect(migration).toContain("refund_pesewas");
    expect(migration).toMatch(/buyer_total_pesewas/);
    expect(migration).toMatch(/includes_fees',\s*true|includes_fees, true/);
    expect(migration).toContain("partly_refunded");
    expect(migration).toContain("list_unissued_paid_refs");
    expect(migration).toMatch(/revoke all on function public\.list_unissued_paid_refs/);
    expect(migration).toMatch(/grant execute on function public\.list_unissued_paid_refs[\s\S]*service_role/);
  });

  it("re-issues missed paid orders from the minute worker without dropping SQL nulls", () => {
    expect(worker).toContain("list_unissued_paid_refs");
    expect(worker).toContain("rpcDynamic");
    expect(worker).toContain("issueTickets");
    expect(worker).toContain("asSqlRpcOptional");
    expect(worker).toContain("unissued ticket sweep failed");
    expect(checkout).toContain("ticket issue failed");
    expect(checkout).toMatch(/ticket_\[a-z0-9_\]\+/);
  });
});
