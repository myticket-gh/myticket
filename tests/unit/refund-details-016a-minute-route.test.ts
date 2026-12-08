import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  client: null as null | {
    from: () => {
      insert: () => { select: () => { single: () => Promise<{ data: { id: string }; error: null }> } };
    };
    rpc: ReturnType<typeof vi.fn>;
  },
  deliver: vi.fn(async (_client: unknown) => undefined),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => state.client,
}));

vi.mock("@/lib/refund-details/deliver", () => ({
  deliverRefundDetailsNotices: (client: unknown) => state.deliver(client),
}));

import { POST } from "@/app/api/internal/minute-worker/route";

function authorized() {
  return new Request("http://localhost/api/internal/minute-worker", {
    method: "POST",
    headers: { Authorization: "Bearer test-secret" },
  });
}

beforeEach(() => {
  vi.unstubAllEnvs();
  state.deliver.mockReset();
  state.deliver.mockResolvedValue(undefined);
  state.client = {
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { id: "hb-016a" }, error: null }),
        }),
      }),
    }),
    rpc: vi.fn(async () => ({ data: null, error: null })),
  };
});

describe("016a minute route", () => {
  it("does not call the sender when the minute is unauthorised", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    const res = await POST(new Request("http://localhost/api/internal/minute-worker", { method: "POST" }));
    expect(res.status).toBe(401);
    expect(state.deliver).not.toHaveBeenCalled();
  });

  it("does not call the sender on the dry-run path", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    state.client = null;
    const res = await POST(authorized());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { heartbeatId?: string };
    expect(body.heartbeatId).toBe("dry-run-no-db");
    expect(state.deliver).not.toHaveBeenCalled();
  });

  it("calls the sender when payout release is off, and a sender error still returns the heartbeat", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "false");
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    state.deliver.mockRejectedValueOnce(new Error("sender_down"));
    const res = await POST(authorized());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok?: boolean; heartbeatId?: string };
    expect(body).toEqual({ ok: true, heartbeatId: "hb-016a" });
    expect(state.deliver).toHaveBeenCalledTimes(1);
  });
});
