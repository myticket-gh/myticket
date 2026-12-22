import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildRateLimitResponse,
  nextWindowStart,
} from "@/lib/rate-limit/helpers";
import {
  checkRateLimit,
  clientIpFromHeaders,
  rateLimitBucket,
  retryAfterSecondsFromReset,
} from "@/lib/rate-limit/check";
import { resetRateLimits } from "@/lib/rate-limit/memory";

describe("rate-limit helpers", () => {
  it("computes window start aligned to window seconds", () => {
    const now = 1_700_000_123;
    const start = nextWindowStart(now, 60);
    expect(start).toBe(1_700_000_100);
  });

  it("returns 429 payload shape", () => {
    const body = buildRateLimitResponse(30);
    expect(body).toEqual({
      message: "Too many tries. Wait a moment, then try again.",
      retryAfterSeconds: 30,
    });
    expect(JSON.stringify(body)).not.toContain("422");
  });
});

describe("client IP extraction", () => {
  it("prefers cf-connecting-ip over x-forwarded-for", () => {
    const headers = new Headers({
      "cf-connecting-ip": "198.51.100.20",
      "x-forwarded-for": "203.0.113.9, 192.0.2.1",
    });
    expect(clientIpFromHeaders(headers)).toBe("198.51.100.20");
  });

  it("takes the first untrusted x-forwarded-for hop when cf-connecting-ip is absent", () => {
    const headers = new Headers({
      "x-forwarded-for": " 203.0.113.44 , 192.0.2.8, 10.0.0.1",
    });
    expect(clientIpFromHeaders(headers)).toBe("203.0.113.44");
  });

  it("falls back to unknown when no usable address is present", () => {
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});

describe("rate-limit keying", () => {
  it("prefers a claim, session, or device identifier over IP", () => {
    expect(
      rateLimitBucket({
        action: "ticket-pass",
        identifiers: ["claim:mt_abc", "session:cookie"],
        ip: "203.0.113.10",
      }),
    ).toBe("ticket-pass:claim:mt_abc");
  });

  it("falls back to IP when no stronger identifier is available", () => {
    expect(
      rateLimitBucket({
        action: "ticket-find",
        identifiers: ["", null, undefined],
        ip: "203.0.113.10",
      }),
    ).toBe("ticket-find:ip:203.0.113.10");
  });
});

describe("retryAfterSecondsFromReset", () => {
  it("returns at least one second from the window reset timestamp", () => {
    const nowMs = Date.parse("2026-12-22T12:00:00.400Z");
    const resetAt = "2026-12-22T12:00:00.000Z";
    expect(retryAfterSecondsFromReset(resetAt, nowMs)).toBe(1);
  });

  it("ceils remaining whole seconds until reset", () => {
    const nowMs = Date.parse("2026-12-22T12:00:00.000Z");
    const resetAt = "2026-12-22T12:00:02.100Z";
    expect(retryAfterSecondsFromReset(resetAt, nowMs)).toBe(3);
  });
});

describe("checkRateLimit local preview memory path", () => {
  afterEach(() => {
    resetRateLimits();
    vi.unstubAllEnvs();
  });

  it("enforces the limit in local preview and reports retryAfterSeconds", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const input = { key: "preview-user", action: "demo", limit: 2, windowSeconds: 60 };
    const first = await checkRateLimit(null, input, 1_700_000_100_000);
    const second = await checkRateLimit(null, input, 1_700_000_100_100);
    const third = await checkRateLimit(null, input, 1_700_000_100_200);
    expect(first).toMatchObject({ allowed: true, ok: true, remaining: 1 });
    expect(second).toMatchObject({ allowed: true, ok: true, remaining: 0 });
    expect(third.allowed).toBe(false);
    expect(third.ok).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("resets the local preview window after it expires", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const input = { key: "preview-reset", action: "demo", limit: 1, windowSeconds: 1 };
    expect((await checkRateLimit(null, input, 5_000)).allowed).toBe(true);
    expect((await checkRateLimit(null, input, 5_100)).allowed).toBe(false);
    expect((await checkRateLimit(null, input, 6_100)).allowed).toBe(true);
  });
});
