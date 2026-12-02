import { describe, expect, it } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";

describe("free claim idempotency", () => {
  it("reuses one key for the same phone and refuses a different phone", async () => {
    const key = "free-claim-same-key-01";
    const first = await memoryStore().freeClaim({
      eventId: "e-free",
      tierId: "t-free",
      quantity: 1,
      name: "Kojo Boateng",
      phone: "+233241110001",
      key,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const retry = await memoryStore().freeClaim({
      eventId: "e-free",
      tierId: "t-free",
      quantity: 1,
      name: "Kojo Boateng",
      phone: "+233241110001",
      key,
    });
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;
    expect(retry.orderId).toBe(first.orderId);

    const second = await memoryStore().freeClaim({
      eventId: "e-free",
      tierId: "t-free",
      quantity: 1,
      name: "Ama Mensah",
      phone: "+233241110002",
      key,
    });
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.error).toBe("idempotency_conflict");
    const rows = memoryStore().orders.filter((order) => order.key === key);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.phone).toBe("+233241110001");
  });
});
