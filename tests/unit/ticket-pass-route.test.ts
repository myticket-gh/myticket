import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/tickets/pass/route";
import { memoryStore } from "@/lib/checkout/memory";
import { resetIssuedTickets } from "@/lib/tickets/issue";

function localEnv() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `test:${Buffer.alloc(32, 5).toString("base64url")}`);
}

async function pendingReference(key: string) {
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
    phone: "+233241110088",
    email: "ama@example.test",
  });
  expect(pay.ok).toBe(true);
  if (!pay.ok || !pay.reference) throw new Error("pay");
  return pay.reference;
}

describe("ticket pass route", () => {
  afterEach(() => {
    resetIssuedTickets();
    memoryStore().orders.length = 0;
    memoryStore().holds.length = 0;
    memoryStore().payments.length = 0;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("logs a safe error and returns 503 when issue throws", async () => {
    const reference = await pendingReference("pass-throw-key-0001");
    const order = memoryStore().orders.find((item) => item.status === "pending_payment");
    if (!order) throw new Error("order");
    const payment = memoryStore().payments.find((item) => item.reference === reference);
    if (!payment) throw new Error("payment");
    memoryStore().markPaid(reference, payment.amountPesewas, "GHS");
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (async () => {
      throw new DOMException("backup ABCD2345 and wrapping key", "NotSupportedError");
    }) as SubtleCrypto["deriveBits"];
    try {
      const response = await GET(new Request(`http://localhost/api/tickets/pass?reference=${reference}`));
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ found: false });
      expect(logged).toHaveBeenCalled();
      const flat = logged.mock.calls.flat().map(String).join(" ");
      expect(flat).toContain("ticket pass failed");
      expect(flat).not.toContain("ABCD2345");
      expect(flat).not.toContain("pbkdf2");
      expect(flat).not.toContain("wrapping");
      expect(flat).not.toContain(reference);
    } finally {
      crypto.subtle.deriveBits = original;
    }
  });

  it("returns 404 for a missing order and does not log", async () => {
    localEnv();
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await GET(new Request("http://localhost/api/tickets/pass?reference=mt_not_a_real_order_at_all"));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ found: false });
    expect(logged).not.toHaveBeenCalled();
  });

  it("returns 404 for an unpaid order and does not log the error", async () => {
    const reference = await pendingReference("pass-unpaid-key-0001");
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await GET(new Request(`http://localhost/api/tickets/pass?reference=${reference}`));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ found: false });
    expect(logged).not.toHaveBeenCalled();
  });

  it("returns 404 when both or neither of reference and token are present", async () => {
    localEnv();
    const neither = await GET(new Request("http://localhost/api/tickets/pass"));
    const both = await GET(new Request("http://localhost/api/tickets/pass?reference=mt_abcdefgh&token=abcdefghijklmnop"));
    expect(neither.status).toBe(404);
    expect(both.status).toBe(404);
    expect(await neither.json()).toEqual({ found: false });
    expect(await both.json()).toEqual({ found: false });
  });
});
