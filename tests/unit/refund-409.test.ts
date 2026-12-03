import { afterEach, describe, expect, it, vi } from "vitest";

import { refundTestCharge } from "@/lib/payments/paystack";
import { listFailedRefunds, recordRefundFailure, retryFailedRefunds } from "@/lib/payments/refund-retry";

const secret = "sk_test_unit_placeholder";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("an already-used refund reference", () => {
  it("does not treat a Paystack 409 as a failed refund", async () => {
    const result = await refundTestCharge(
      { reference: "mt_original", amountPesewas: 2500, refundReference: "rf-already-used" },
      secret,
      (async () => new Response(JSON.stringify({ message: "Duplicate reference" }), { status: 409 })) as typeof fetch,
    );
    expect(result).toMatchObject({ ok: false, existing: true });

    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    recordRefundFailure("mt_409_once", 2500, "event_cancelled", Date.now(), "rf-already-used");
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      (async (_url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
        return new Response(JSON.stringify({ message: "Duplicate reference" }), { status: 409 });
      }) as typeof fetch,
    );
    await retryFailedRefunds();
    expect(bodies[0]).toMatchObject({ reference: "rf-already-used" });
    const failed = await listFailedRefunds();
    expect(failed.some((job) => job.reference === "mt_409_once")).toBe(false);
  });
});
