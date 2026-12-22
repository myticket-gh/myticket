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

  it("does not drop a later refund status for the same refund id as a replay", async () => {
    const seen: string[] = [];
    const remember = async (id: string) => {
      if (seen.includes(id)) return "replay" as const;
      seen.push(id);
      return "new" as const;
    };
    const pending = JSON.stringify({
      event: "refund.pending",
      data: { id: 55, status: "pending", reference: "rf-abc", transaction_reference: "mt_x" },
    });
    const processed = JSON.stringify({
      event: "refund.processed",
      data: { id: 55, status: "processed", reference: "rf-abc", transaction_reference: "mt_x" },
    });
    await handlePaystackWebhook({
      ...signed(pending),
      remember,
      verify: async () => ({ ok: false, reason: "refund" }),
      markPaid: async () => ({ ok: false, result: "ignored" }),
    });
    const second = await handlePaystackWebhook({
      ...signed(processed),
      remember,
      verify: async () => ({ ok: false, reason: "refund" }),
      markPaid: async () => ({ ok: false, result: "ignored" }),
    });
    expect(second.body.replay).not.toBe(true);
    expect(seen).toEqual(["refund.pending:55:pending", "refund.processed:55:processed"]);
  });

  it("rejects a refund webhook with a bad signature", async () => {
    const body = JSON.stringify({ event: "refund.processed", data: { id: 1, status: "processed" } });
    const res = await handlePaystackWebhook({
      rawBody: body,
      signature: "deadbeef",
      secret,
      remember: async () => "new",
      verify: async () => ({ ok: false, reason: "no" }),
      markPaid: async () => ({ ok: false, result: "no" }),
    });
    expect(res.status).toBe(401);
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

  it("returns 503 when charge.success verify fails transiently", async () => {
    const body = JSON.stringify({
      event: "charge.success",
      data: { id: 21, reference: "mt_transient", status: "success" },
    });
    let marked = false;
    const res = await handlePaystackWebhook({
      ...signed(body),
      remember: async () => "new",
      verify: async () => ({ ok: false, reason: "verify_failed" }),
      markPaid: async () => {
        marked = true;
        return { ok: true, result: "issued" };
      },
    });
    expect(res.status).toBe(503);
    expect(marked).toBe(false);
  });

  it("returns 503 when charge.success verify throws", async () => {
    const body = JSON.stringify({
      event: "charge.success",
      data: { id: 22, reference: "mt_throw", status: "success" },
    });
    const res = await handlePaystackWebhook({
      ...signed(body),
      remember: async () => "new",
      verify: async () => {
        throw new Error("timeout");
      },
      markPaid: async () => ({ ok: true, result: "issued" }),
    });
    expect(res.status).toBe(503);
  });
});

