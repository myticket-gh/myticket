import { describe, expect, it } from "vitest";

import { freeTicketRedemptionFits } from "@/lib/checkout/free-allowance";
import { memoryStore } from "@/lib/checkout/memory";

describe("100% coupon free allowance", () => {
  it("fits inside the free 100 and refuses once those places are taken", () => {
    expect(freeTicketRedemptionFits({ people: 1, alreadyUsed: 99 })).toBe(true);
    expect(freeTicketRedemptionFits({ people: 1, alreadyUsed: 100 })).toBe(false);
    expect(freeTicketRedemptionFits({ people: 1, alreadyUsed: 100, packLeft: 1 })).toBe(true);
  });

  it("counts a 100% redemption and still allows a partial discount", async () => {
    const store = memoryStore();
    if (!store.events.some((event) => event.id === "e-allow")) {
      store.events.push({
        id: "e-allow",
        slug: "allowance-night",
        title: "Allowance Night",
        venue: "Accra",
        description: "A paid night used to count free coupons.",
        startsAt: "2027-08-01T19:00:00.000Z",
        endsAt: "2027-08-01T23:00:00.000Z",
        hostName: "Accra Collective",
        posterUrl: "/home/posters/p17.jpg",
        isExample: false,
        status: "published",
        visibility: "public",
        organizerId: "org-example",
        tiers: [{ id: "t-allow", name: "General", pricePesewas: 25000, admitsCount: 1, quantity: 200, remaining: 200 }],
      });
      store.coupons.push(
        { eventId: "e-allow", code: "GUESTLIST", kind: "percent", percentOff: 100, uses: 0, active: true },
        { eventId: "e-allow", code: "HALF", kind: "percent", percentOff: 50, uses: 0, active: true },
      );
    }

    const first = await store.createHold("e-allow", "t-allow", 1, "allowance-hold-key-1");
    expect(first.ok).toBe(true);
    if (!first.ok || !first.orderId) return;
    const applied = store.applyCoupon(first.orderId, "GUESTLIST");
    expect(applied.ok).toBe(true);
    const saved = store.orders.find((order) => order.id === first.orderId);
    expect(saved?.facePesewas).toBe(0);
    expect(saved?.buyerTotalPesewas).toBe(0);

    const already = store.orders.filter((order) => order.eventId === "e-allow" && order.facePesewas === 0 && order.status === "paid").length;
    for (let index = already; index < 99; index += 1) {
      store.orders.push({
        id: `allow-paid-${index}`,
        eventId: "e-allow",
        organizerId: "org-example",
        holdId: "",
        status: "paid",
        ticketPesewas: 0,
        bookingFeePesewas: 0,
        paymentFeePesewas: 0,
        buyerTotalPesewas: 0,
        facePesewas: 0,
        createdAt: Date.now(),
        tierId: "t-allow",
        quantity: 1,
        admitsCount: 1,
        unitPrice: 25000,
      });
    }

    const second = await store.createHold("e-allow", "t-allow", 1, "allowance-hold-key-2");
    expect(second.ok).toBe(true);
    if (!second.ok || !second.orderId) return;
    const blocked = store.applyCoupon(second.orderId, "GUESTLIST");
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.error).toBe("allowance");
    expect(store.orders.find((order) => order.id === second.orderId)?.coupon).toBeUndefined();

    const third = await store.createHold("e-allow", "t-allow", 1, "allowance-hold-key-3");
    expect(third.ok).toBe(true);
    if (!third.ok || !third.orderId) return;
    const half = store.applyCoupon(third.orderId, "HALF");
    expect(half.ok).toBe(true);
    expect(store.orders.find((order) => order.id === third.orderId)?.facePesewas).toBeGreaterThan(0);
  });
});
