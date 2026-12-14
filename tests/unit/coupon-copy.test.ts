import { describe, expect, it } from "vitest";

import { checkoutMessage, couponAppliedLine, couponProblemLine } from "@/lib/checkout/copy";

describe("coupon sheet copy", () => {
  it("names the code, and adds a description only when one is given", () => {
    expect(couponAppliedLine("SAVE")).toBe("SAVE applied.");
    expect(couponAppliedLine("FRIENDS10", "10% off the ticket price")).toBe(
      "FRIENDS10 applied: 10% off the ticket price",
    );
    expect(couponAppliedLine("SAVE", "  ")).toBe("SAVE applied.");
  });

  it("uses the s04d sentences for wrong, expired, and used up", () => {
    expect(couponProblemLine("FRIEND10", checkoutMessage("wrong"))).toBe(
      "We can't find that code. Check the spelling.",
    );
    expect(couponProblemLine("SUMMER24", checkoutMessage("expired"))).toBe("SUMMER24 has expired.");
    expect(couponProblemLine("EARLY50", checkoutMessage("used_up"))).toBe("EARLY50 has been used up.");
    expect(couponProblemLine("LATER", checkoutMessage("not_active"))).toBe("This code isn't working right now.");
  });
});
