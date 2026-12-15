import { describe, expect, it } from "vitest";

import { formatCedis } from "@/lib/fees/quote";
import { buyerPaysPesewas, couponBlock, couponCard, ROLE_ROWS } from "@/lib/organizer/setup-model";

describe("organiser setup", () => {
  it("prices the frame passes with the buyer total", () => {
    expect(formatCedis(buyerPaysPesewas(25000))).toBe("GH¢\u00a0271.80");
    expect(formatCedis(buyerPaysPesewas(50000))).toBe("GH¢\u00a0542.07");
    expect(formatCedis(buyerPaysPesewas(20000))).toBe("GH¢\u00a0217.75");
    expect(formatCedis(buyerPaysPesewas(15000))).toBe("GH¢\u00a0163.69");
  });

  it("turns a 100 percent coupon into a free ticket", () => {
    const card = couponCard(25000, "percent", "100");
    expect(card.free).toBe(true);
    expect(card.struck).toBe("GH¢\u00a0271.80");
    expect(card.next).toBe("Free");
  });

  it("lets the owner save 100 percent and stops a co-host above 50", () => {
    expect(couponBlock("owner", { kind: "percent", percent: 100 }, [25000])).toBeNull();
    expect(couponBlock("cohost", { kind: "percent", percent: 50 }, [25000])).toBeNull();
    expect(couponBlock("cohost", { kind: "percent", percent: 51 }, [25000])).toBe("coupon_limit");
    expect(couponBlock("owner", { kind: "fixed", amountPesewas: 25001 }, [25000, 10000])).toBe("coupon_price");
    expect(couponBlock("cohost", { kind: "fixed", amountPesewas: 6000 }, [25000, 10000])).toBe("coupon_limit");
    expect(couponBlock("owner", { kind: "fixed", amountPesewas: 6000 }, [25000, 10000])).toBeNull();
  });

  it("keeps guest-list tickets and payouts on the owner", () => {
    const guest = ROLE_ROWS.find((row) => row.label === "Add free guest-list tickets");
    const payouts = ROLE_ROWS.find((row) => row.label === "Payouts");
    expect(guest).toEqual({ label: "Add free guest-list tickets", owner: "yes", cohost: "no", gate: "no" });
    expect(payouts).toEqual({ label: "Payouts", owner: "yes", cohost: "no", gate: "no" });
  });
});
