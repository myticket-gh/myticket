import { describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/internal/minute-worker/route";

describe("minute-worker", () => {
  it("returns 401 without CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    const res = await POST(new Request("http://localhost/api/internal/minute-worker", { method: "POST" }));
    expect(res.status).toBe(401);
    vi.unstubAllEnvs();
  });

  it("returns 401 with wrong bearer token", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    const res = await POST(
      new Request("http://localhost/api/internal/minute-worker", {
        method: "POST",
        headers: { Authorization: "Bearer wrong" },
      }),
    );
    expect(res.status).toBe(401);
    vi.unstubAllEnvs();
  });
});