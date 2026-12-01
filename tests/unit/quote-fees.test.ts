import { describe, expect, it } from "vitest";

import { formatCedis, quoteOrder } from "@/lib/fees/quote";

describe("quoteOrder golden fees (D-38, D-39, D-152)", () => {
  it("GH¢100 → GH¢109.64", () => {
    const q = quoteOrder([{ unitPricePesewas: 10_000, quantity: 1, admitsCount: 1 }]);
    expect(q.buyerTotalPesewas).toBe(10_964);
    expect(q.ticketPesewas).toBe(10_000);
    expect(q.bookingFeePesewas).toBe(750);
    expect(q.paymentFeePesewas).toBe(214);
    expect(formatCedis(q.buyerTotalPesewas)).toBe("GH¢\u00a0109.64");
  });

  it("GH¢250 → GH¢271.80", () => {
    const q = quoteOrder([{ unitPricePesewas: 25_000, quantity: 1, admitsCount: 1 }]);
    expect(q.buyerTotalPesewas).toBe(27_180);
    expect(q.ticketPesewas).toBe(25_000);
    expect(formatCedis(q.buyerTotalPesewas)).toBe("GH¢\u00a0271.80");
  });

  it("GH¢225 → GH¢244.77", () => {
    const q = quoteOrder([{ unitPricePesewas: 22_500, quantity: 1, admitsCount: 1 }]);
    expect(q.buyerTotalPesewas).toBe(24_477);
  });

  it("2 × GH¢250 → GH¢543.60", () => {
    const q = quoteOrder([{ unitPricePesewas: 25_000, quantity: 2, admitsCount: 1 }]);
    expect(q.buyerTotalPesewas).toBe(54_360);
    expect(q.ticketPesewas).toBe(50_000);
  });

  it("2 × GH¢250 with 10% off → GH¢489.55", () => {
    const q = quoteOrder([
      { unitPricePesewas: 25_000, quantity: 2, admitsCount: 1, discountBps: 1_000 },
    ]);
    expect(q.ticketPesewas).toBe(45_000);
    expect(q.buyerTotalPesewas).toBe(48_955);
  });

  it("GH¢250 with 20% off → GH¢217.75", () => {
    const q = quoteOrder([
      { unitPricePesewas: 25_000, quantity: 1, admitsCount: 1, discountBps: 2_000 },
    ]);
    expect(q.ticketPesewas).toBe(20_000);
    expect(q.buyerTotalPesewas).toBe(21_775);
  });

  it("Crew of 4 at GH¢900 → GH¢979.09", () => {
    const q = quoteOrder([{ unitPricePesewas: 90_000, quantity: 1, admitsCount: 4 }]);
    expect(q.bookingFeePesewas).toBe(6_000);
    expect(q.ticketPesewas).toBe(90_000);
    expect(q.buyerTotalPesewas).toBe(97_909);
    expect(formatCedis(q.buyerTotalPesewas)).toBe("GH¢\u00a0979.09");
  });

  it("a free or fully discounted ticket charges no fees", () => {
    const free = quoteOrder([{ unitPricePesewas: 0, quantity: 2, admitsCount: 1 }]);
    expect(free.buyerTotalPesewas).toBe(0);
    expect(free.bookingFeePesewas).toBe(0);
    expect(free.free).toBe(true);

    const waived = quoteOrder([
      { unitPricePesewas: 25_000, quantity: 1, admitsCount: 1, discountBps: 10_000 },
    ]);
    expect(waived.ticketPesewas).toBe(0);
    expect(waived.buyerTotalPesewas).toBe(0);
  });

  it("a fixed discount cannot take the ticket below zero", () => {
    const q = quoteOrder([
      { unitPricePesewas: 2_000, quantity: 1, admitsCount: 1, discountPesewas: 9_000 },
    ]);
    expect(q.ticketPesewas).toBe(0);
    expect(q.buyerTotalPesewas).toBe(0);
  });

  it("formats larger cedis with separators", () => {
    expect(formatCedis(1_250_000)).toBe("GH¢\u00a012,500.00");
  });
});
