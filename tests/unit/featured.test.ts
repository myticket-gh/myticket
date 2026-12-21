import { describe, expect, it } from "vitest";

import {
  FEATURED_FRAMES,
  featuredGrossUp,
  featuredQuote,
  formatFeaturedCedis,
  isFeaturedFrame,
} from "@/lib/featured/model";
import { memoryAvailability, memoryCreateBooking, memoryMarkPaid } from "@/lib/featured/store";

describe("featured quotes", () => {
  it("grosses up 7 Accra homepage days to GH₵ 713.92", () => {
    const quote = featuredQuote("accra_homepage", 7);
    expect(quote.subtotalPesewas).toBe(70_000);
    expect(quote.totalPesewas).toBe(71_392);
    expect(quote.paymentFeePesewas).toBe(1_392);
    expect(formatFeaturedCedis(quote.totalPesewas)).toBe("GH₵ 713.92");
    expect(featuredGrossUp(70_000)).toBe(71_392);
  });

  it("recognises the 10 preview frame ids", () => {
    expect(FEATURED_FRAMES).toHaveLength(10);
    for (const id of FEATURED_FRAMES) expect(isFeaturedFrame(id)).toBe(true);
    expect(isFeaturedFrame("s06")).toBe(false);
  });
});

describe("featured memory capacity", () => {
  it("refuses a fourth homepage slot on the same day", () => {
    const day = "2027-01-04";
    for (let i = 0; i < 3; i += 1) {
      const created = memoryCreateBooking({
        eventId: "e-highlife",
        placement: "accra_homepage",
        city: "accra",
        category: null,
        startDate: day,
        endDate: day,
        idempotencyKey: `cap-home-${i}-${day}`,
      });
      expect(created.ok).toBe(true);
    }
    const fourth = memoryCreateBooking({
      eventId: "e-highlife",
      placement: "accra_homepage",
      city: "accra",
      category: null,
      startDate: day,
      endDate: day,
      idempotencyKey: `cap-home-4-${day}`,
    });
    expect(fourth).toEqual({ ok: false, error: "featured_full" });
    expect(memoryAvailability("accra_homepage", "accra", null, day, day)[0]?.remaining).toBe(0);
  });

  it("counts an all-cities slot toward Accra homepage capacity", () => {
    const day = "2027-01-05";
    expect(
      memoryCreateBooking({
        eventId: "e-highlife",
        placement: "all_cities",
        city: "accra",
        category: null,
        startDate: day,
        endDate: day,
        idempotencyKey: `cap-all-${day}`,
      }).ok,
    ).toBe(true);
    for (let i = 0; i < 2; i += 1) {
      expect(
        memoryCreateBooking({
          eventId: "e-highlife",
          placement: "accra_homepage",
          city: "accra",
          category: null,
          startDate: day,
          endDate: day,
          idempotencyKey: `cap-all-home-${i}-${day}`,
        }).ok,
      ).toBe(true);
    }
    expect(
      memoryCreateBooking({
        eventId: "e-highlife",
        placement: "accra_homepage",
        city: "accra",
        category: null,
        startDate: day,
        endDate: day,
        idempotencyKey: `cap-all-home-full-${day}`,
      }),
    ).toEqual({ ok: false, error: "featured_full" });
  });

  it("marks a local booking paid only when the amount matches", () => {
    const created = memoryCreateBooking({
      eventId: "e-highlife",
      placement: "category_top",
      city: "accra",
      category: "Music",
      startDate: "2027-01-06",
      endDate: "2027-01-06",
      idempotencyKey: "pay-featured-local-key",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const reference = created.slot.paystackReference ?? "";
    expect(memoryMarkPaid(reference, 1, "GHS")).toEqual({ ok: false, error: "amount_mismatch" });
    const paid = memoryMarkPaid(reference, created.slot.totalPesewas, "GHS");
    expect(paid.ok).toBe(true);
  });
});
