import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { markPaidFromVerify } from "@/lib/checkout/server";
import { handlePaystackWebhook } from "@/lib/payments/webhook";
import { paystackSignature } from "@/lib/payments/paystack";
import { issueTickets, resetIssuedTickets } from "@/lib/tickets/issue";

const secret = "sk_test_unit_placeholder";

function localEnv() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `test:${Buffer.alloc(32, 5).toString("base64url")}`);
}

async function openOrder(key: string) {
  localEnv();
  const held = await memoryStore().createHold("e-highlife", "t-100", 1, key);
  expect(held.ok).toBe(true);
  if (!held.ok || typeof held.orderId !== "string") throw new Error("hold");
  const pay = memoryStore().createPayment({
    orderId: held.orderId,
    idempotencyKey: `${key}-pay`,
    channel: "momo",
    network: "mtn",
    name: "Ama Mensah",
    phone: "+233241110099",
    email: "ama@example.test",
  });
  expect(pay.ok).toBe(true);
  if (!pay.ok || !pay.reference || typeof pay.amountPesewas !== "number") throw new Error("pay");
  const order = memoryStore().orders.find((item) => item.id === held.orderId);
  if (!order) throw new Error("order");
  return { reference: pay.reference, amount: pay.amountPesewas, order };
}

describe("ticket issue outcome", () => {
  afterEach(() => {
    resetIssuedTickets();
    memoryStore().orders.length = 0;
    memoryStore().holds.length = 0;
    memoryStore().payments.length = 0;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("leaves an in-hold payment paid with no tickets", async () => {
    const { reference, amount, order } = await openOrder("outcome-hold-key-0001");
    const marked = memoryStore().markPaid(reference, amount, "GHS");
    expect(marked.result).toBe("paid");
    expect(order.status).toBe("paid");
    expect(order.outcome).toBe("paid");
    expect(memoryStore().orders.filter((item) => item.id === order.id && item.status === "paid")).toHaveLength(1);
  });

  it("issues the paid count in memory and only then marks the order issued", async () => {
    const { reference, amount, order } = await openOrder("outcome-issue-key-0001");
    memoryStore().markPaid(reference, amount, "GHS");
    order.outcome = "paid";
    const issued = await issueTickets(reference);
    expect(issued.tickets).toHaveLength(order.quantity * order.admitsCount);
    expect(issued.replay).toBe(false);
    expect(order.outcome).toBe("issued");
  });

  it("does not fail the payment when issue throws, and does not report issued", async () => {
    const { reference, amount, order } = await openOrder("outcome-throw-key-0001");
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (async () => {
      throw new DOMException("backup ABCD2345 and wrapping key", "NotSupportedError");
    }) as SubtleCrypto["deriveBits"];
    try {
      const body = JSON.stringify({
        event: "charge.success",
        data: { id: 4242, reference, status: "success", amount },
      });
      const result = handlePaystackWebhook({
        rawBody: body,
        signature: paystackSignature(body, secret),
        secret,
        remember: async () => "new",
        verify: async () => ({ ok: true, reference, amountPesewas: amount, currency: "GHS", status: "success" }),
        markPaid: (paidReference, paidAmount, currency) => markPaidFromVerify(paidReference, paidAmount, currency),
      });
      await expect(result).resolves.toMatchObject({ status: 200 });
      expect(order.outcome).not.toBe("issued");
      expect(order.outcome).toBe("paid");
      const flat = logged.mock.calls.flat().map(String).join(" ");
      expect(flat).toContain("ticket issue failed");
      expect(flat).not.toContain("ABCD2345");
      expect(flat).not.toContain("pbkdf2");
      expect(flat).not.toContain("wrapping");
    } finally {
      crypto.subtle.deriveBits = original;
    }
  });

  it("completes a paid order that still has no tickets", async () => {
    const { reference, amount, order } = await openOrder("outcome-retry-key-0001");
    memoryStore().markPaid(reference, amount, "GHS");
    order.outcome = "paid";
    const first = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (async () => {
      throw new DOMException("NotSupportedError", "NotSupportedError");
    }) as SubtleCrypto["deriveBits"];
    try {
      await expect(issueTickets(reference)).rejects.toThrow();
      expect(order.outcome).not.toBe("issued");
    } finally {
      crypto.subtle.deriveBits = first;
    }
    const issued = await issueTickets(reference);
    expect(issued.tickets).toHaveLength(order.quantity * order.admitsCount);
    expect(order.outcome).toBe("issued");
  });
});
