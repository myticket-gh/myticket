import { describe, expect, it, vi } from "vitest";

import {
  getPaystackTransferLimits,
  isPayoutReleaseEnabled,
} from "@/lib/payments/paystack-transfer-limits";

describe("paystack transfer limits", () => {
  it("reads limits from PAYSTACK_TRANSFER_*_PESOWAS env", () => {
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", "4000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS", "20000000");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS", "45000000");
    expect(getPaystackTransferLimits()).toEqual({
      maxPesowas: 4_000_000,
      hourlyMaxPesowas: 20_000_000,
      dailyMaxPesowas: 45_000_000,
    });
    vi.unstubAllEnvs();
  });

  it("keeps payout release disabled by default (D-144)", () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "");
    expect(isPayoutReleaseEnabled()).toBe(false);
    vi.unstubAllEnvs();
  });
});