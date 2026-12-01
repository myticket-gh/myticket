import { describe, expect, it } from "vitest";

import {
  MOMO_REFUND_APPROVED_MESSAGE,
  MOMO_REFUND_IN_PROGRESS_MESSAGE,
} from "@/lib/payments/refund-copy";

describe("refund copy (D-169)", () => {
  it("uses canonical approved-refund MoMo promise", () => {
    expect(MOMO_REFUND_APPROVED_MESSAGE).toBe(
      "We've approved your refund. It will go back to the Mobile Money wallet you paid with, within 14 working days.",
    );
    expect(MOMO_REFUND_APPROVED_MESSAGE).not.toMatch(/3-5|1–5|1-5/);
  });

  it("uses tk7 in-progress timing without Paystack network headline", () => {
    expect(MOMO_REFUND_IN_PROGRESS_MESSAGE).toContain("14 working days");
    expect(MOMO_REFUND_IN_PROGRESS_MESSAGE).not.toMatch(/3-5/);
  });
});