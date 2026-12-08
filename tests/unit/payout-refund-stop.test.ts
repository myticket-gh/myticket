import { afterEach, describe, expect, it, vi } from "vitest";

const rpcCalls = vi.hoisted(() => [] as { fn: string; args: Record<string, unknown> }[]);
const stopAnswer = vi.hoisted(() => ({
  kind: "opened" as "opened" | "empty" | "undefined" | "string" | "shapeless" | "error" | "not_released",
}));
const counterAnswer = vi.hoisted(() => ({
  kind: "count" as "count" | "error" | "null" | "string" | "missing",
}));
const stopErrors = vi.hoisted(() => new Map<string, number>());

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === "note_post_release_stop_error") {
        if (counterAnswer.kind === "error") return { data: null, error: { message: "counter down" } };
        if (counterAnswer.kind === "null") return { data: null, error: null };
        if (counterAnswer.kind === "string") return { data: "nope", error: null };
        if (counterAnswer.kind === "missing") return { data: { ok: true, attempts: 1 }, error: null };
        const reference = String(args.p_reference ?? "");
        const attempts = (stopErrors.get(reference) ?? 0) + 1;
        stopErrors.set(reference, attempts);
        return { data: { ok: true, attempts, escalate: attempts >= 3 }, error: null };
      }
      if (fn === "refund_reference_for_payment") {
        return { data: "rf-stop-lookup", error: null };
      }
      if (fn !== "record_post_release_refund_for_payment") {
        return { data: null, error: null };
      }
      const reference = String(args.p_reference ?? "");
      if (stopAnswer.kind === "error") return { data: null, error: { message: "db down" } };
      stopErrors.delete(reference);
      if (stopAnswer.kind === "empty") return { data: null, error: null };
      if (stopAnswer.kind === "undefined") return { data: undefined, error: null };
      if (stopAnswer.kind === "string") return { data: "ok", error: null };
      if (stopAnswer.kind === "shapeless") return { data: { unexpected: true }, error: null };
      if (stopAnswer.kind === "not_released") return { data: { ok: false, error: "not_released" }, error: null };
      return { data: { ok: true, refunded_pesewas: 40_000 }, error: null };
    },
  }),
  createClient: async () => ({ rpc: async () => ({ data: null, error: null }) }),
}));

import { settleRefund } from "@/lib/payments/refund-retry";

afterEach(() => {
  rpcCalls.length = 0;
  stopAnswer.kind = "opened";
  counterAnswer.kind = "count";
  stopErrors.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function production() {
  vi.stubEnv("APP_ENV", "production");
  vi.stubEnv("ENVIRONMENT", "production");
  vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
}

function stopNotes() {
  return rpcCalls.filter((call) => call.fn === "note_post_release_stop_blocked");
}

describe("post-release refund stop", () => {
  it("asks the database to record the GH¢2,000 stop before charging Paystack", async () => {
    production();
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    await settleRefund({ reference: "mt_released", amountPesewas: 40_000, reason: "date_change" });
    expect(rpcCalls.map((call) => call.fn)).toContain("record_post_release_refund_for_payment");
    expect(rpcCalls[0]?.args).toMatchObject({ p_reference: "mt_released", p_amount: 40_000 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ["null", "empty"],
    ["undefined", "undefined"],
    ["a string", "string"],
    ["an object with neither ok nor error", "shapeless"],
  ] as const)("sends nothing when the stop answer is %s", async (_label, kind) => {
    stopAnswer.kind = kind;
    production();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: { id: 1, status: "pending" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = await settleRefund({
      reference: "mt_empty_stop",
      amountPesewas: 40_000,
      refundReference: "rf-empty-stop",
      reason: "date_change",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(stopNotes()).toHaveLength(1);
    expect(stopNotes()[0]?.args).toMatchObject({ p_reference: "mt_empty_stop" });
    expect(result).toBe("skipped");
  });

  it("skips a stop RPC error without marking the refund, then sends one refund once the check can be read", async () => {
    stopAnswer.kind = "error";
    production();
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) => {
      void url;
      return new Response(JSON.stringify({ data: { id: 1, status: "pending" } }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchImpl);
    const first = await settleRefund({
      reference: "mt_retry_stop",
      amountPesewas: 40_000,
      refundReference: "rf-retry-stop",
      reason: "date_change",
    });
    expect(first).toBe("skipped");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(stopNotes()).toHaveLength(0);

    stopAnswer.kind = "not_released";
    const second = await settleRefund({
      reference: "mt_retry_stop",
      amountPesewas: 40_000,
      refundReference: "rf-retry-stop",
      reason: "date_change",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("https://api.paystack.co/refund");
    expect(second).not.toBe("skipped");
    expect(stopNotes()).toHaveLength(0);
  });

  it("marks the refund for the owner only after the third consecutive stop error and never calls Paystack", async () => {
    stopAnswer.kind = "error";
    production();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: { id: 1, status: "pending" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchImpl);
    for (const attempt of [1, 2, 3]) {
      const result = await settleRefund({
        reference: "mt_three_errors",
        amountPesewas: 40_000,
        refundReference: "rf-three-errors",
        reason: "date_change",
      });
      expect(result).toBe("skipped");
      expect(fetchImpl).not.toHaveBeenCalled();
      expect(stopNotes()).toHaveLength(attempt === 3 ? 1 : 0);
    }
    expect(stopNotes()[0]?.args).toMatchObject({ p_reference: "mt_three_errors" });
  });

  it.each([
    ["an error", "error"],
    ["null", "null"],
    ["a string", "string"],
    ["no escalate flag", "missing"],
  ] as const)("marks the refund when the stop counter returns %s and never calls Paystack", async (_label, kind) => {
    stopAnswer.kind = "error";
    counterAnswer.kind = kind;
    production();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: { id: 1, status: "pending" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = await settleRefund({
      reference: "mt_counter_gap",
      amountPesewas: 40_000,
      refundReference: "rf-counter-gap",
      reason: "date_change",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(stopNotes()).toHaveLength(1);
    expect(stopNotes()[0]?.args).toMatchObject({ p_reference: "mt_counter_gap" });
    expect(result).toBe("skipped");
  });
});
