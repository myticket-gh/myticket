import { describe, expect, it } from "vitest";

import { readLimitedBody } from "@/lib/scanner/body";
import { POST } from "@/app/api/gate/redeem/route";
import { resetRateLimits } from "@/lib/rate-limit/memory";

describe("gate redeem route", () => {
  it("rejects a chunked body over the cap and fails closed", async () => {
    function huge(): Request {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(70 * 1024));
          controller.close();
        },
      });
      return new Request("http://127.0.0.1/api/gate/redeem", {
        method: "POST",
        body: stream,
        duplex: "half",
      } as RequestInit);
    }
    const limited = await readLimitedBody(huge());
    expect(limited.ok).toBe(false);
    const response = await POST(huge());
    expect(response.status).toBe(413);
    resetRateLimits();
    const closed = await POST(
      new Request("http://127.0.0.1/api/gate/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: "missing-token", code: "000000" }),
      }),
    );
    expect(closed.ok).toBe(false);
    expect(closed.status).toBeGreaterThanOrEqual(400);
  });

  it("locks the route after eight code attempts", async () => {
    resetRateLimits();
    let status = 0;
    for (let attempt = 0; attempt < 9; attempt += 1) {
      const response = await POST(
        new Request("http://127.0.0.1/api/gate/redeem", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: "rate-limit-token", code: "111111", deviceHash: "device-hash-value1" }),
        }),
      );
      status = response.status;
    }
    expect(status).toBe(429);
  });
});
