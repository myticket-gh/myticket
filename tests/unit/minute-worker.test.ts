import { describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/internal/minute-worker/route";

const sweepRpc = vi.fn().mockResolvedValue({ data: 0, error: null });

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { id: "hb-test" }, error: null }),
        }),
      }),
    }),
    rpc: sweepRpc,
  }),
}));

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

  it("calls sweep_expired_outbox_leases after heartbeat when authorized", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("CRON_SECRET", "test-secret");
    sweepRpc.mockClear();
    const res = await POST(
      new Request("http://localhost/api/internal/minute-worker", {
        method: "POST",
        headers: { Authorization: "Bearer test-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(sweepRpc).toHaveBeenCalledWith("sweep_expired_outbox_leases");
    vi.unstubAllEnvs();
  });

  it("answers 503 config_missing outside local when the My Ticket Paystack secret is missing", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_legacy_sentinel_value");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const res = await POST(
      new Request("http://localhost/api/internal/minute-worker", {
        method: "POST",
        headers: { Authorization: "Bearer test-secret" },
      }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "config_missing" });
    vi.unstubAllEnvs();
  });
});