import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/internal/minute-worker/route";

const calls = vi.hoisted(() => [] as { fn: string; args?: Record<string, unknown> }[]);
const claim = vi.hoisted(() => ({ claimed: true, attemptId: "" }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { id: "hb-test" }, error: null }),
        }),
      }),
    }),
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      calls.push({ fn, args });
      if (fn === "claim_daily_paystack_balance") {
        return { data: { ok: true, claimed: claim.claimed, attempt_id: claim.attemptId || null }, error: null };
      }
      if (fn === "list_pending_payment_refs") return { data: [], error: null };
      return { data: null, error: null };
    },
  }),
}));

afterEach(() => {
  calls.length = 0;
  claim.claimed = true;
  claim.attemptId = "";
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function workerRequest(): Request {
  return new Request("http://127.0.0.1/api/internal/minute-worker", {
    method: "POST",
    headers: { Authorization: "Bearer test-secret" },
  });
}

describe("daily Paystack balance check", () => {
  it("runs from the minute worker when payout release is off, and only after a daily claim", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ data: [{ currency: "GHS", balance: 250_000 }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const res = await POST(workerRequest());
    expect(res.status).toBe(200);
    expect(calls.map((call) => call.fn)).toContain("claim_daily_paystack_balance");
    expect(calls.map((call) => call.fn)).not.toContain("release_due_payouts");
    expect(fetchImpl).toHaveBeenCalled();
    const finish = calls.find((call) => call.fn === "finish_daily_paystack_balance");
    expect(finish?.args).toMatchObject({ p_ok: true, p_balance_pesewas: 250_000 });

    calls.length = 0;
    claim.claimed = false;
    fetchImpl.mockClear();
    const skipped = await POST(workerRequest());
    expect(skipped.status).toBe(200);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(calls.map((call) => call.fn)).not.toContain("finish_daily_paystack_balance");
  });

  it("records unknown and does not call Paystack when the claim is not won", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    claim.claimed = false;
    const fetchImpl = vi.fn(async () => new Response("no", { status: 500 }));
    vi.stubGlobal("fetch", fetchImpl);
    const res = await POST(workerRequest());
    expect(res.status).toBe(200);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(calls.map((call) => call.fn)).toContain("claim_daily_paystack_balance");
    expect(calls.map((call) => call.fn)).toContain("release_due_payouts");
  });

  it("records an unknown balance by finishing the same claim attempt", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    claim.claimed = true;
    claim.attemptId = "11111111-1111-4111-8111-111111111111";
    const fetchImpl = vi.fn(async () => new Response("no", { status: 500 }));
    vi.stubGlobal("fetch", fetchImpl);
    const res = await POST(workerRequest());
    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalled();
    const finish = calls.find((call) => call.fn === "finish_daily_paystack_balance");
    expect(finish?.args).toMatchObject({
      p_ok: false,
      p_balance_pesewas: null,
      p_attempt: claim.attemptId,
    });
  });
});
