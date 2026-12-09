import { describe, expect, it } from "vitest";

import { formatHomePrice } from "@/lib/events/home";

describe("formatHomePrice", () => {
  it("writes cedis with a non-breaking space and two decimals", () => {
    const price = formatHomePrice(25000);
    expect(price).toBe("GH¢\u00a0250.00");
    expect(price).toContain("\u00a0");
    expect(price).not.toContain("GH¢ ");
  });

  it("groups thousands", () => {
    expect(formatHomePrice(1_250_000)).toBe("GH¢\u00a012,500.00");
  });

  it("says Free for a zero price and does not prefix From", () => {
    expect(formatHomePrice(0)).toBe("Free");
    expect(formatHomePrice(0, true)).toBe("Free");
  });

  it("prefixes From when the figure is a starting price", () => {
    expect(formatHomePrice(25000, true)).toBe("From GH¢\u00a0250.00");
  });
});
