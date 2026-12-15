import { describe, expect, it } from "vitest";

import { paystackSignature } from "@/lib/payments/paystack";
import { payoutDecision, readyPayoutFacts } from "@/lib/payments/payout-gates";
import { handlePaystackWebhook } from "@/lib/payments/webhook";

const now = Date.UTC(2026, 11, 2, 18, 0, 0);
const secret = "sk_test_money_flow";

describe("money-flow gates", () => {
  it("does not pay out before the event ends, and an earlier reason wins", () => {
    const future = readyPayoutFacts(now);
    future.endsAtMs = now + 60_000;
    future.openRefund = true;
    expect(payoutDecision(future)).toEqual({ decision: "review", reason: "not_ended" });

    const soon = readyPayoutFacts(now);
    soon.endsAtMs = now - 60 * 60 * 1000;
    soon.openRefund = true;
    expect(payoutDecision(soon)).toEqual({ decision: "review", reason: "too_soon" });
  });

  it("does not release while a refund is still open, and does not release twice", () => {
    const open = readyPayoutFacts(now);
    open.openRefund = true;
    expect(payoutDecision(open)).toEqual({ decision: "review", reason: "open_refund" });

    const first = payoutDecision(readyPayoutFacts(now));
    expect(first).toEqual({ decision: "release", reason: "ok", already: false });
    const again = readyPayoutFacts(now);
    again.alreadyReleased = true;
    again.openRefund = true;
    expect(payoutDecision(again)).toEqual({ decision: "release", reason: "ok", already: true });
  });

  it("holds when the release switch is off or payouts are paused", () => {
    const off = readyPayoutFacts(now);
    off.releaseEnabled = false;
    expect(payoutDecision(off).reason).toBe("release_switch_off");
    const paused = readyPayoutFacts(now);
    paused.paused = true;
    expect(payoutDecision(paused).reason).toBe("payouts_paused");
  });

  it("treats a replayed charge webhook as a no-op", async () => {
    const body = JSON.stringify({ event: "charge.success", data: { id: 9, reference: "ref-1", status: "success", amount: 1000 } });
    let marks = 0;
    const res = await handlePaystackWebhook({
      rawBody: body,
      signature: paystackSignature(body, secret),
      secret,
      remember: async () => "replay",
      verify: async () => ({ ok: true, reference: "ref-1", amountPesewas: 1000, currency: "GHS", status: "success" }),
      markPaid: async () => {
        marks += 1;
        return { ok: true, result: "paid" };
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.replay).toBe(true);
    expect(marks).toBe(0);
  });
});
