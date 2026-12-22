import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PaystackModeError,
  assertPaystackSecret,
  assertPaystackTestSecret,
} from "@/lib/payments/paystack";

const TEST_SECRET = "sk_test_unit_placeholder";
const LIVE_SECRET = "sk_" + "live_unit_placeholder";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("assertPaystackSecret", () => {
  it("rejects a live secret on staging", () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("MYTICKET_PAYSTACK_ALLOW_LIVE", "true");
    expect(() => assertPaystackSecret(LIVE_SECRET)).toThrow(PaystackModeError);
  });

  it("rejects a live secret in production when the live flag is unset", () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_PAYSTACK_ALLOW_LIVE", "");
    expect(() => assertPaystackSecret(LIVE_SECRET)).toThrow(PaystackModeError);
  });

  it("allows a live secret only in production with the live flag set to true", () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_PAYSTACK_ALLOW_LIVE", "true");
    expect(assertPaystackSecret(LIVE_SECRET)).toBe(LIVE_SECRET);
  });

  it("allows a test secret on staging, local, and production", () => {
    for (const environment of ["staging", "local", "production"] as const) {
      vi.stubEnv("ENVIRONMENT", environment);
      expect(assertPaystackSecret(TEST_SECRET)).toBe(TEST_SECRET);
    }
  });

  it("rejects a live secret in local even when the live flag is true", () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_PAYSTACK_ALLOW_LIVE", "true");
    expect(() => assertPaystackSecret(LIVE_SECRET)).toThrow(PaystackModeError);
  });

  it("keeps assertPaystackTestSecret as an alias of assertPaystackSecret", () => {
    expect(assertPaystackTestSecret).toBe(assertPaystackSecret);
    vi.stubEnv("ENVIRONMENT", "staging");
    expect(assertPaystackTestSecret(TEST_SECRET)).toBe(TEST_SECRET);
    expect(() => assertPaystackTestSecret(LIVE_SECRET)).toThrow(PaystackModeError);
  });
});
