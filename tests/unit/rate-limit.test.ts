import { describe, expect, it } from "vitest";
import {
  buildRateLimitResponse,
  nextWindowStart,
} from "@/lib/rate-limit/helpers";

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