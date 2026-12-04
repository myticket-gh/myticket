import { afterEach, describe, expect, it, vi } from "vitest";

const rpcCalls = vi.hoisted(() => [] as { fn: string; args: Record<string, unknown> }[]);
const stopMode = vi.hoisted(() => ({ value: "ok" as "ok" | "error" }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (stopMode.value === "error" && fn === "record_post_release_refund_for_payment") {
        return { data: null, error: { message: "db down" } };
      }
      return { data: { ok: true, refunded_pesewas: 40_000 }, error: null };
    },
  }),
  createClient: async () => ({ rpc: async () => ({ data: null, error: null }) }),
}));

import { settleRefund } from "@/lib/payments/refund-retry";

afterEach(() => {
  rpcCalls.length = 0;
  stopMode.value = "ok";
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("post-release refund stop", () => {
  it("asks the database to record the GH¢2,000 stop before charging Paystack", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    await settleRefund({ reference: "mt_released", amountPesewas: 40_000, reason: "date_change" });
    expect(rpcCalls.map((call) => call.fn)).toContain("record_post_release_refund_for_payment");
    expect(rpcCalls[0]?.args).toMatchObject({ p_reference: "mt_released", p_amount: 40_000 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not charge Paystack when the post-release stop fails", async () => {
    stopMode.value = "error";
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    await settleRefund({ reference: "mt_stop_down", amountPesewas: 40_000, reason: "date_change" });
    await settleRefund({ reference: "mt_stop_down", amountPesewas: 40_000, reason: "retry" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(rpcCalls.map((call) => call.fn)).toContain("note_post_release_stop_blocked");
  });
});
