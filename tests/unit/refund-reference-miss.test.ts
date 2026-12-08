import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { chargeRefund, retryFailedRefunds, settleRefund } from "@/lib/payments/refund-retry";

const secret = "sk_test_unit_placeholder";
const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({ rpc }),
  createClient: async () => {
    throw new Error("no user client in this test");
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
  memoryStore().refundRetries.splice(0, memoryStore().refundRetries.length);
});

function captureRefunds(status = 409) {
  const bodies: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
    const target = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (target.includes("/refund") && method === "GET") {
      const reference = new URL(target).searchParams.get("reference");
      return new Response(JSON.stringify({ data: [{ id: 9, reference, status: "pending" }] }), { status: 200 });
    }
    if (target.includes("/refund")) {
      bodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return new Response(JSON.stringify({ message: status === 409 ? "Duplicate reference" : "error" }), { status });
    }
    return new Response("{}", { status: 200 });
  }) as typeof fetch);
  return bodies;
}

function production() {
  vi.stubEnv("ENVIRONMENT", "production");
  vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
}

function localPreview() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
}

function notedResults() {
  return rpc.mock.calls.filter((call) => call[0] === "note_refund_result").map((call) => call[1] as { p_ok?: boolean; p_error?: string });
}

describe("a missing refund reference", () => {
  it("does not call Paystack or return rf-<payment reference> when the lookup is empty", async () => {
    production();
    rpc.mockResolvedValue({ data: null, error: null });
    const bodies = captureRefunds();
    const charged = await chargeRefund({ reference: "mt_miss_null", amountPesewas: 2500 });
    expect(bodies).toEqual([]);
    expect(charged.refundReference ?? "").not.toBe("rf-mt_miss_null");
    expect(String(charged.refundReference ?? "")).not.toMatch(/^rf-/);
  });

  it("does not call Paystack when the lookup returns a value that is not an rf- reference", async () => {
    production();
    rpc.mockResolvedValue({ data: "pay-mt_miss_other", error: null });
    const bodies = captureRefunds();
    const charged = await chargeRefund({ reference: "mt_miss_other", amountPesewas: 1800 });
    expect(bodies).toEqual([]);
    expect(charged.refundReference ?? "").not.toBe("rf-mt_miss_other");
    expect(String(charged.refundReference ?? "")).not.toMatch(/^rf-/);
  });

  it("records needs_attention with missing_refund_reference and does not send or mark the refund sent", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "record_post_release_refund_for_payment") {
        return { data: { ok: false, error: "not_released" }, error: null };
      }
      return { data: null, error: null };
    });
    const bodies = captureRefunds(200);
    await settleRefund({ reference: "mt_miss_row", amountPesewas: 2500, reason: "late_refund" });
    await retryFailedRefunds();
    expect(bodies).toEqual([]);
    expect(notedResults()).toEqual([
      expect.objectContaining({
        p_reference: "mt_miss_row",
        p_error: "missing_refund_reference",
      }),
    ]);
    expect(notedResults().some((row) => row?.p_ok === true)).toBe(false);
  });

  it("records needs_attention in local preview instead of inventing rf-<payment reference>", async () => {
    localPreview();
    const bodies = captureRefunds(200);
    const charged = await chargeRefund({ reference: "mt_local_miss", amountPesewas: 900 });
    expect(bodies).toEqual([]);
    expect(charged.refundReference ?? "").not.toBe("rf-mt_local_miss");
    await settleRefund({ reference: "mt_local_miss", amountPesewas: 900, reason: "amount_mismatch" });
    await retryFailedRefunds();
    expect(bodies).toEqual([]);
    const job = memoryStore().refundRetries.find((item) => item.reference === "mt_local_miss");
    const recorded = job as unknown as { status?: string; lastError?: string; last_error?: string } | undefined;
    expect(recorded?.status).toBe("needs_attention");
    expect(recorded?.lastError ?? recorded?.last_error).toBe("missing_refund_reference");
    expect(recorded?.status).not.toBe("failed");
    expect(recorded?.status).not.toBe("sent");
  });

  it("still sends an explicit rf- reference and treats a pending duplicate as in flight", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "record_post_release_refund_for_payment") {
        return { data: { ok: false, error: "not_released" }, error: null };
      }
      return { data: null, error: null };
    });
    const bodies = captureRefunds(409);
    await settleRefund({
      reference: "mt_explicit",
      amountPesewas: 2500,
      refundReference: "rf-explicit-1",
      reason: "late_refund",
    });
    expect(bodies[0]).toMatchObject({ transaction: "mt_explicit", reference: "rf-explicit-1" });
    expect(notedResults()).toEqual([expect.objectContaining({ p_reference: "rf-explicit-1", p_ok: true })]);
    expect(notedResults().some((row) => row?.p_ok === false)).toBe(false);
  });

  it("still sends the looked-up rf- reference and treats a pending duplicate as in flight", async () => {
    production();
    rpc.mockImplementation(async (name: string) => {
      if (name === "record_post_release_refund_for_payment") {
        return { data: { ok: false, error: "not_released" }, error: null };
      }
      if (name === "refund_reference_for_payment") return { data: "rf-looked-up-1", error: null };
      return { data: null, error: null };
    });
    const bodies = captureRefunds(409);
    await settleRefund({ reference: "mt_looked", amountPesewas: 2500, reason: "duplicate_refund" });
    expect(bodies[0]).toMatchObject({ transaction: "mt_looked", reference: "rf-looked-up-1" });
    expect(notedResults()).toEqual([expect.objectContaining({ p_reference: "rf-looked-up-1", p_ok: true })]);
    expect(notedResults().some((row) => row?.p_ok === false)).toBe(false);
  });

  it("still sends an explicit rf- reference from local preview", async () => {
    localPreview();
    const bodies = captureRefunds(409);
    const charged = await chargeRefund({
      reference: "mt_local_explicit",
      amountPesewas: 400,
      refundReference: "rf-local-explicit",
    });
    expect(bodies[0]).toMatchObject({ transaction: "mt_local_explicit", reference: "rf-local-explicit" });
    expect(charged.refundReference).toBe("rf-local-explicit");
    expect(charged.existing).toBe(true);
    expect(charged.ok).toBe(true);
  });
});
