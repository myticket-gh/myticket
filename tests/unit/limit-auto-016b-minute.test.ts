import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  client: null as null | {
    from: () => {
      insert: () => { select: () => { single: () => Promise<{ data: { id: string }; error: null }> } };
    };
    rpc: ReturnType<typeof vi.fn>;
  },
  deliver: vi.fn(async () => undefined),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => state.client,
}));

vi.mock("@/lib/refund-details/deliver", () => ({
  deliverRefundDetailsNotices: () => state.deliver(),
}));

import { POST } from "@/app/api/internal/minute-worker/route";

function authorized() {
  return new Request("http://localhost/api/internal/minute-worker", {
    method: "POST",
    headers: { Authorization: "Bearer test-secret" },
  });
}

function rpcNames(): string[] {
  return (state.client?.rpc.mock.calls ?? []).map((call) => String(call[0]));
}

beforeEach(() => {
  vi.unstubAllEnvs();
  state.deliver.mockReset();
  state.deliver.mockResolvedValue(undefined);
  state.client = {
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { id: "hb-016b" }, error: null }),
        }),
      }),
    }),
    rpc: vi.fn(async (fn: string) => {
      if (fn === "auto_approve_limit_requests") throw new Error("limit_auto_down");
      return { data: null, error: null };
    }),
  };
});

describe("016b minute hook", () => {
  it("leaves the cron worker starting the minute route and does not run this rule in scheduled()", () => {
    const source = readFileSync("cloudflare/worker.mjs", "utf8");
    expect(source).toContain("ctx.waitUntil(runMinute(env))");
    expect(source).not.toContain("auto_approve_limit_requests");
    expect(source).not.toContain("queue_limit_auto_daily_summary");
  });

  it("calls automatic approval after the refund-details sender, outside the payout-release flag", () => {
    const source = readFileSync("src/app/api/internal/minute-worker/route.ts", "utf8");
    const dry = source.indexOf('heartbeatId: "dry-run-no-db"');
    const dryStart = source.indexOf("if (!supabase)");
    const sender = source.indexOf("deliverRefundDetailsNotices(supabase)");
    const auto = source.indexOf('rpc("auto_approve_limit_requests"');
    const summary = source.indexOf('rpc("queue_limit_auto_daily_summary"');
    expect(dry).toBeGreaterThan(0);
    expect(sender).toBeGreaterThan(dry);
    expect(auto).toBeGreaterThan(sender);
    expect(summary).toBeGreaterThan(auto);
    expect(source.slice(dryStart, dry)).not.toContain("auto_approve_limit_requests");
    expect(source.slice(Math.max(0, auto - 120), auto + 280)).toMatch(
      /try\s*\{[\s\S]*auto_approve_limit_requests[\s\S]*\}\s*catch/,
    );
    expect(source.slice(Math.max(0, summary - 80), summary + 220)).toMatch(
      /try\s*\{[\s\S]*queue_limit_auto_daily_summary[\s\S]*\}\s*catch/,
    );
  });

  it("does not call the rule when the minute is unauthorised", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    const res = await POST(new Request("http://localhost/api/internal/minute-worker", { method: "POST" }));
    expect(res.status).toBe(401);
    expect(rpcNames()).not.toContain("auto_approve_limit_requests");
  });

  it("does nothing for this rule on the dry-run path", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    state.client = null;
    const res = await POST(authorized());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { heartbeatId?: string };
    expect(body.heartbeatId).toBe("dry-run-no-db");
    expect(state.deliver).not.toHaveBeenCalled();
  });

  it("runs the rule when payout release is off, and an error still returns the heartbeat", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "false");
    const res = await POST(authorized());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok?: boolean; heartbeatId?: string };
    expect(body).toEqual({ ok: true, heartbeatId: "hb-016b" });
    expect(rpcNames()).toContain("auto_approve_limit_requests");
    expect(rpcNames()).toContain("queue_limit_auto_daily_summary");
    const auto = state.client?.rpc.mock.calls.find((call) => call[0] === "auto_approve_limit_requests");
    expect(auto?.[1]).toEqual({ p_limit: 5 });
  });
});
