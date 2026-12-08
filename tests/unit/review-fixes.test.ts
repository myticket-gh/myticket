import { describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { verifyAndMark } from "@/lib/checkout/server";
import { cedisToPesewas } from "@/lib/checkout/phone";
import { refundTestCharge } from "@/lib/payments/paystack";
import { allowAction, resetRateLimits } from "@/lib/rate-limit/memory";
import { appEnvironment } from "@/lib/runtime-env";
import { bearerMatches } from "@/lib/security/bearer";

describe("review fixes", () => {
  it("treats an unset environment as production", () => {
    expect(appEnvironment({})).toBe("production");
    expect(appEnvironment({ ENVIRONMENT: "" })).toBe("production");
    expect(appEnvironment({ APP_ENV: "local" })).toBe("local");
    expect(appEnvironment({ ENVIRONMENT: "staging" })).toBe("staging");
  });

  it("compares the cron secret without depending on length", () => {
    expect(bearerMatches("Bearer night-key", "night-key")).toBe(true);
    expect(bearerMatches("Bearer no", "night-key")).toBe(false);
    expect(bearerMatches("Bearer night-key-extra", "night-key")).toBe(false);
    expect(bearerMatches(null, "night-key")).toBe(false);
    expect(bearerMatches("Bearer night-key", undefined)).toBe(false);
  });

  it("converts coupon cedis in whole pesewas", () => {
    expect(cedisToPesewas("10.10")).toBe(1010);
    expect(cedisToPesewas("19.99")).toBe(1999);
    expect(cedisToPesewas("10.999")).toBeNull();
  });

  it("limits repeated checkout attempts", () => {
    resetRateLimits();
    expect(allowAction("hold:test", 2, 60_000, 1_000)).toBe(true);
    expect(allowAction("hold:test", 2, 60_000, 1_001)).toBe(true);
    expect(allowAction("hold:test", 2, 60_000, 1_002)).toBe(false);
  });

  it("asks Paystack test mode to refund a mismatched charge", async () => {
    const urls: string[] = [];
    const fetchImpl = async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ data: { id: 1, status: "pending" } }), { status: 200 });
    };
    const result = await refundTestCharge(
      { reference: "mt_review", amountPesewas: 10964 },
      "sk_test_unit_placeholder",
      fetchImpl as typeof fetch,
    );
    expect(result.ok).toBe(true);
    expect(urls).toEqual(["https://api.paystack.co/refund"]);
    await expect(refundTestCharge({ reference: "mt_review" }, "sk_" + "live_secret", fetchImpl as typeof fetch)).rejects.toThrow(
      /test secret/,
    );
  });

  it("does not send Paystack when a mismatched local charge has no rf- reference", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    const store = memoryStore();
    const held = await store.createHold("e-highlife", "t-100", 1, "review-hold-key-0001");
    expect(held.ok).toBe(true);
    if (!held.ok || !held.orderId) return;
    const payment = store.createPayment({
      orderId: held.orderId,
      idempotencyKey: "review-pay-key-00001",
      channel: "card",
      network: null,
      name: "Ama Mensah",
      phone: "+233241234567",
      email: "ama@example.test",
    });
    expect(payment.ok).toBe(true);
    if (!payment.ok) return;
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      async (url: string) => {
        urls.push(String(url));
        if (String(url).includes("/refund")) return new Response("{}", { status: 200 });
        return new Response(
          JSON.stringify({
            data: { status: "success", amount: 1, currency: "GHS", reference: payment.reference },
          }),
          { status: 200 },
        );
      },
    );
    const marked = await verifyAndMark(payment.reference);
    expect(marked && "marked" in marked && marked.marked.result).toBe("amount_mismatch");
    expect(urls.some((url) => url.includes("/refund"))).toBe(false);
    expect(urls.some((url) => url.includes(payment.reference))).toBe(true);
    expect(memoryStore().refundRetries.find((job) => job.reference === payment.reference)?.status).toBe("needs_attention");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("extends a hold by five minutes once", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const store = memoryStore();
    const held = await store.createHold("e-highlife", "t-250", 1, "review-extend-key-001");
    expect(held.ok).toBe(true);
    if (!held.ok || !held.holdId) return;
    const hold = store.holds.find((item) => item.id === held.holdId);
    expect(hold).toBeTruthy();
    if (!hold) return;
    hold.expiresAt = Date.now() + 60_000;
    const extended = store.extendHold(held.holdId);
    expect(extended.ok).toBe(true);
    if (!("expiresAt" in extended) || !extended.expiresAt) return;
    const minutes = (new Date(extended.expiresAt).getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(4);
    expect(minutes).toBeLessThan(6);
    vi.unstubAllEnvs();
  });
});
