import { describe, expect, it } from "vitest";

import { handlePaystackWebhook } from "@/lib/payments/webhook";
import { paystackSignature } from "@/lib/payments/paystack";

const secret = "sk_test_unit_placeholder";

function signed(body: string, key = secret) {
  return { rawBody: body, signature: paystackSignature(body, key), secret: key };
}

describe("paystack webhook", () => {
  it("rejects a forged signature with 401 and does not mark paid", async () => {
    let marked = false;
    const res = await handlePaystackWebhook({
      rawBody: "{}",
      signature: "deadbeef",
      secret,
      remember: async () => "new",
      verify: async () => ({ ok: true, reference: "mt_x", amountPesewas: 1, currency: "GHS", status: "success" }),
      markPaid: async () => {
        marked = true;
        return { ok: true, result: "issued" };
      },
    });
    expect(res.status).toBe(401);
    expect(marked).toBe(false);
  });

  it("treats a replay as a no-op", async () => {
    const body = JSON.stringify({ event: "charge.success", data: { id: 99, reference: "mt_x", status: "success" } });
    let marks = 0;
    const res = await handlePaystackWebhook({
      ...signed(body),
      remember: async () => "replay",
      verify: async () => ({ ok: true, reference: "mt_x", amountPesewas: 10964, currency: "GHS", status: "success" }),
      markPaid: async () => {
        marks += 1;
        return { ok: true, result: "issued" };
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.replay).toBe(true);
    expect(marks).toBe(0);
  });

  it("marks paid only after verify confirms amount, currency, and reference", async () => {
    const body = JSON.stringify({
      event: "charge.success",
      data: { id: 7, reference: "mt_real", status: "success", amount: 1 },
    });
    let seen: unknown[] = [];
    const res = await handlePaystackWebhook({
      ...signed(body),
      remember: async () => "new",
      verify: async () => ({ ok: true, reference: "mt_real", amountPesewas: 10964, currency: "GHS", status: "success" }),
      markPaid: async (reference, amount, currency) => {
        seen = [reference, amount, currency];
        return { ok: true, result: "issued" };
      },
    });
    expect(res.status).toBe(200);
    expect(seen).toEqual(["mt_real", 10964, "GHS"]);
  });

  it("refuses a live secret", async () => {
    const live = "sk_" + "live_not_a_real_key";
    const body = "{}";
    const res = await handlePaystackWebhook({
      rawBody: body,
      signature: paystackSignature(body, live),
      secret: live,
      remember: async () => "new",
      verify: async () => ({ ok: false, reason: "no" }),
      markPaid: async () => ({ ok: true, result: "issued" }),
    });
    expect(res.status).toBe(401);
  });
});
