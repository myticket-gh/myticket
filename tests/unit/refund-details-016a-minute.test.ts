import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("016a minute hook", () => {
  it("leaves the cron worker starting the minute route inside waitUntil", () => {
    const source = readFileSync("cloudflare/worker.mjs", "utf8");
    expect(source).toContain("ctx.waitUntil(runMinute(env))");
    expect(source).not.toContain("claim_refund_details_outbox");
    expect(source).not.toContain("deliverRefundDetailsNotices");
  });

  it("calls the refund-details sender after the balance check, inside its own try, and not on the dry-run path", () => {
    const source = readFileSync("src/app/api/internal/minute-worker/route.ts", "utf8");
    const dry = source.indexOf('heartbeatId: "dry-run-no-db"');
    const balance = source.indexOf("runDailyPaystackBalanceCheck(supabase, paystackSecret)");
    const sender = source.indexOf("deliverRefundDetailsNotices(supabase)");
    const dryStart = source.indexOf("if (!supabase)");
    expect(dry).toBeGreaterThan(0);
    expect(dryStart).toBeGreaterThan(0);
    expect(balance).toBeGreaterThan(dry);
    expect(sender).toBeGreaterThan(balance);
    expect(source.slice(dryStart, dry)).not.toContain("deliverRefundDetailsNotices");
    const around = source.slice(Math.max(0, sender - 80), sender + 220);
    expect(around).toMatch(/try\s*\{[\s\S]*deliverRefundDetailsNotices\(supabase\)[\s\S]*\}\s*catch/);
  });
});
