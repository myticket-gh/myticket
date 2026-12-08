import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { refundTestCharge } from "@/lib/payments/paystack";
import { listFailedRefunds, recordRefundFailure, retryFailedRefunds, settleRefund } from "@/lib/payments/refund-retry";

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

function scripted(steps: Array<{ status: number; json: unknown }>) {
  const urls: string[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    urls.push(`${(init?.method ?? "GET").toUpperCase()} ${String(url)}`);
    const step = steps[urls.length - 1] ?? { status: 500, json: {} };
    return new Response(JSON.stringify(step.json), { status: step.status });
  }) as typeof fetch;
  return { urls, fetchImpl };
}

const input = {
  reference: "mt_original",
  amountPesewas: 1000,
  refundReference: "rf-known",
  providerRefundId: "15",
} as Parameters<typeof refundTestCharge>[0];

describe("Paystack refund status", () => {
  it("maps a 409 lookup of failed to a provider failure, not success", async () => {
    const { urls, fetchImpl } = scripted([
      { status: 409, json: { message: "Duplicate reference" } },
      { status: 200, json: { data: [{ id: 15, status: "failed" }] } },
    ]);
    const result = await refundTestCharge(input, secret, fetchImpl);
    expect(urls.some((url) => url.startsWith("GET ") && url.includes("/refund"))).toBe(true);
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ outcome: "provider_failed", providerStatus: "failed" });
  });

  it("maps a looked-up processed, pending, and processing refund", async () => {
    const processed = scripted([
      { status: 409, json: { message: "Duplicate reference" } },
      { status: 200, json: { data: [{ id: 15, status: "processed" }] } },
    ]);
    expect(await refundTestCharge(input, secret, processed.fetchImpl)).toMatchObject({
      ok: true,
      outcome: "succeeded",
      providerStatus: "processed",
    });
    const pending = scripted([
      { status: 409, json: { message: "Duplicate reference" } },
      { status: 200, json: { data: [{ id: 15, status: "pending" }] } },
    ]);
    expect(await refundTestCharge(input, secret, pending.fetchImpl)).toMatchObject({
      ok: true,
      outcome: "in_flight",
      providerStatus: "pending",
    });
    const processing = scripted([
      { status: 409, json: { message: "Duplicate reference" } },
      { status: 200, json: { data: [{ id: 15, status: "processing" }] } },
    ]);
    expect(await refundTestCharge(input, secret, processing.fetchImpl)).toMatchObject({
      ok: true,
      outcome: "in_flight",
      providerStatus: "processing",
    });
  });

  it("maps needs-attention the same way as failed", async () => {
    const { fetchImpl } = scripted([{ status: 200, json: { data: { id: 15, status: "needs-attention" } } }]);
    const result = await refundTestCharge(input, secret, fetchImpl);
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ outcome: "provider_failed", providerStatus: "needs-attention" });
  });

  it("does not treat a 2xx body with status failed as success", async () => {
    const { fetchImpl } = scripted([{ status: 200, json: { data: { id: 15, status: "failed" } } }]);
    const result = await refundTestCharge(input, secret, fetchImpl);
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ outcome: "provider_failed", providerStatus: "failed" });
  });

  it("puts a Paystack 4xx other than 409 on the admin list and does not post it again", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const posts: string[] = [];
    vi.stubGlobal(
      "fetch",
      (async (url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET").toUpperCase() === "POST") posts.push(String(url));
        return new Response(JSON.stringify({ message: "Transaction not found" }), { status: 400 });
      }) as typeof fetch,
    );
    await settleRefund({
      reference: "mt_rejected_400",
      amountPesewas: 1000,
      refundReference: "rf-rejected-400",
      reason: "event_cancelled",
    });
    const listed = await listFailedRefunds();
    expect(listed).toEqual([
      expect.objectContaining({ reference: "mt_rejected_400", status: "needs_attention" }),
    ]);
    await retryFailedRefunds();
    expect(posts).toHaveLength(1);
  });

  it.each([408, 429])("retries a Paystack %s and does not mark it needs attention", async (status) => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const reference = `mt_retry_${status}`;
    const posts: string[] = [];
    vi.stubGlobal(
      "fetch",
      (async (url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET").toUpperCase() === "POST") posts.push(String(url));
        return new Response(JSON.stringify({ message: "retry" }), { status });
      }) as typeof fetch,
    );
    await settleRefund({
      reference,
      amountPesewas: 1000,
      refundReference: `rf-retry-${status}`,
      reason: "event_cancelled",
    });
    const listed = await listFailedRefunds();
    expect(listed.some((job) => job.reference === reference && job.status === "needs_attention")).toBe(false);
    await retryFailedRefunds(Date.now() + 10 * 60_000);
    expect(posts.length).toBeGreaterThan(1);
    const again = await listFailedRefunds();
    expect(again.some((job) => job.reference === reference && job.status === "needs_attention")).toBe(false);
    expect(again).toEqual([expect.objectContaining({ reference, status: "failed" })]);
  });

  it("uses our refund from a 409 list and ignores an earlier row", async () => {
    const matched = scripted([
      { status: 409, json: { message: "Duplicate reference" } },
      {
        status: 200,
        json: {
          data: [
            { id: 99, reference: "rf-other", status: "processed" },
            { id: 15, reference: "rf-known", status: "failed" },
          ],
        },
      },
    ]);
    expect(await refundTestCharge(input, secret, matched.fetchImpl)).toMatchObject({
      ok: false,
      outcome: "provider_failed",
      providerStatus: "failed",
      providerRefundId: "15",
    });
  });

  it("returns unknown when a 409 list has no matching id or reference", async () => {
    const unmatched = scripted([
      { status: 409, json: { message: "Duplicate reference" } },
      { status: 200, json: { data: [{ id: 99, reference: "rf-other", status: "processed" }] } },
    ]);
    expect(await refundTestCharge(input, secret, unmatched.fetchImpl)).toMatchObject({
      ok: false,
      outcome: "unknown",
    });
  });

  it("returns unknown when the status is unrecognised or the lookup fails", async () => {
    const unknown = scripted([{ status: 200, json: { data: { id: 15, status: "queued" } } }]);
    expect(await refundTestCharge(input, secret, unknown.fetchImpl)).toMatchObject({ ok: false, outcome: "unknown" });
    const missed = scripted([
      { status: 409, json: { message: "Duplicate reference" } },
      { status: 500, json: { message: "unavailable" } },
    ]);
    expect(await refundTestCharge(input, secret, missed.fetchImpl)).toMatchObject({ ok: false, outcome: "unknown" });
  });

  it("settles a provider failure through apply_refund_event and does not mark it sent", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    rpc.mockImplementation(async (name: string) => {
      if (name === "record_post_release_refund_for_payment") {
        return { data: { ok: false, error: "not_released" }, error: null };
      }
      return { data: null, error: null };
    });
    const { fetchImpl } = scripted([{ status: 200, json: { data: { id: 15, status: "failed" } } }]);
    vi.stubGlobal("fetch", fetchImpl);
    await settleRefund({
      reference: "mt_settle_failed",
      amountPesewas: 1000,
      refundReference: "rf-settle-failed",
      reason: "event_cancelled",
    });
    const noted = rpc.mock.calls.filter((call) => call[0] === "note_refund_result");
    expect(noted.some((call) => call[1]?.p_ok === true)).toBe(false);
    const applied = rpc.mock.calls.filter((call) => call[0] === "apply_refund_event");
    expect(applied).toEqual([
      [
        "apply_refund_event",
        expect.objectContaining({
          p_reference: "rf-settle-failed",
          p_provider_status: "failed",
          p_amount: 1000,
        }),
      ],
    ]);
  });

  it("does not post a refund whose provider status is already failed", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    rpc.mockImplementation(async (name: string) => {
      if (name === "record_post_release_refund_for_payment") {
        return { data: { ok: false, error: "not_released" }, error: null };
      }
      if (name === "list_due_refunds") {
        return {
          data: [
            {
              reference: "mt_already_failed",
              amount_pesewas: 1000,
              tries: 1,
              refund_reference: "rf-already-failed",
              provider_status: "failed",
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    const posts: string[] = [];
    vi.stubGlobal(
      "fetch",
      (async (url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET").toUpperCase() === "POST" && String(url).includes("/refund")) posts.push(String(url));
        return new Response(JSON.stringify({ data: { id: 1, status: "pending" } }), { status: 200 });
      }) as typeof fetch,
    );
    await retryFailedRefunds();
    expect(posts).toEqual([]);
    const noted = rpc.mock.calls.filter((call) => call[0] === "note_refund_result");
    expect(noted.some((call) => call[1]?.p_ok === true)).toBe(false);
  });

  it("stores a provider-failed duplicate as needs attention in local preview", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    recordRefundFailure("mt_local_failed", 1000, "event_cancelled", Date.now(), "rf-local-failed");
    vi.stubGlobal(
      "fetch",
      (async (url: string, init?: RequestInit) => {
        const method = (init?.method ?? "GET").toUpperCase();
        if (method === "GET") return new Response(JSON.stringify({ data: [{ id: 15, reference: "rf-local-failed", status: "failed" }] }), { status: 200 });
        return new Response(JSON.stringify({ message: "Duplicate reference" }), { status: 409 });
      }) as typeof fetch,
    );
    await retryFailedRefunds();
    const job = memoryStore().refundRetries.find((item) => item.reference === "mt_local_failed");
    expect(job?.status).toBe("needs_attention");
    expect(job?.status).not.toBe("sent");
  });
});
