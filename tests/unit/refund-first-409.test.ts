import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/paystack/webhook/route";
import { memoryStore } from "@/lib/checkout/memory";
import { placeHold, startPayment, verifyAndMark } from "@/lib/checkout/server";
import { paystackSignature } from "@/lib/payments/paystack";
import { listFailedRefunds, retryFailedRefunds } from "@/lib/payments/refund-retry";

const secret = "sk_test_unit_placeholder";
const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    rpc,
    from: () => ({
      insert: async () => ({ error: null }),
    }),
  }),
  createClient: async () => {
    throw new Error("no user client in this test");
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
});

function refundBodies(status: number) {
  const bodies: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (target.includes("/refund")) {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ message: "Duplicate reference" }), { status });
    }
    if (target.includes("/transaction/initialize")) {
      return new Response(JSON.stringify({ data: { authorization_url: "https://checkout.paystack.com/first-refund" } }), { status: 200 });
    }
    const reference = target.split("/").pop();
    return new Response(JSON.stringify({ data: { status: "success", amount: 1, currency: "GHS", reference } }), { status: 200 });
  }) as typeof fetch);
  return bodies;
}

describe("the first refund call", () => {
  it("does not store a Paystack 409 on the webhook's first refund as failed", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    const stable = "rf-row-1";
    rpc.mockImplementation(async (name: string) => {
      if (name === "mark_order_paid") {
        return { data: { ok: true, result: "late_refund", refund_pesewas: 2500 }, error: null };
      }
      if (name === "refund_reference_for_payment" || name === "list_due_refunds") {
        return { data: name === "list_due_refunds" ? [{ reference: "mt_webhook_409", amount_pesewas: 2500, refund_reference: stable }] : stable, error: null };
      }
      return { data: null, error: null };
    });
    const bodies = refundBodies(409);
    const rawBody = JSON.stringify({
      event: "charge.success",
      data: { id: 4091, reference: "mt_webhook_409", status: "success", amount: 2500 },
    });
    const response = await POST(
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: { "x-paystack-signature": paystackSignature(rawBody, secret) },
        body: rawBody,
      }),
    );
    expect(response.status).toBe(200);
    expect(bodies[0]?.reference).toBe(stable);
    const noted = rpc.mock.calls.filter((call) => call[0] === "note_refund_result");
    expect(noted.some((call) => call[1]?.p_ok === false)).toBe(false);
    expect(noted.some((call) => call[1]?.p_ok === true)).toBe(true);
  });

  it("does not store a Paystack 409 on the checkout server's first refund as failed", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY", "pk_test_unit");
    const held = await placeHold({
      eventId: "e-highlife",
      tierId: "t-100",
      quantity: 1,
      idempotencyKey: "first-409-hold-0001",
      turnstileToken: "local-turnstile-ok",
      remoteIp: null,
    });
    expect(held.ok).toBe(true);
    if (!held.ok || typeof held.orderId !== "string") return;
    const bodies = refundBodies(409);
    const started = await startPayment({
      orderId: held.orderId,
      idempotencyKey: "first-409-pay-00001",
      channel: "card",
      network: null,
      name: "Ama Mensah",
      phone: "0244123456",
      email: "ama@example.test",
      turnstileToken: "local-turnstile-ok",
      remoteIp: null,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    await verifyAndMark(started.reference);
    expect(bodies[0]?.reference).toBe(`rf-${started.reference}`);
    const failed = await listFailedRefunds();
    expect(failed.some((job) => job.reference === started.reference)).toBe(false);
  });

  it("sends the same rf- reference on the first call that a later retry sends", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY", "pk_test_unit");
    const held = await placeHold({
      eventId: "e-highlife",
      tierId: "t-100",
      quantity: 1,
      idempotencyKey: "first-ref-hold-0001",
      turnstileToken: "local-turnstile-ok",
      remoteIp: null,
    });
    expect(held.ok).toBe(true);
    if (!held.ok || typeof held.orderId !== "string") return;
    const bodies = refundBodies(500);
    const started = await startPayment({
      orderId: held.orderId,
      idempotencyKey: "first-ref-pay-00001",
      channel: "card",
      network: null,
      name: "Ama Mensah",
      phone: "0244123456",
      email: "ama@example.test",
      turnstileToken: "local-turnstile-ok",
      remoteIp: null,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    await verifyAndMark(started.reference);
    const job = memoryStore().refundRetries.find((item) => item.reference === started.reference && item.status === "failed");
    expect(job).toBeTruthy();
    await retryFailedRefunds(job?.nextTryAt);
    expect(bodies[0]?.reference).toMatch(/^rf-/);
    expect(bodies[1]?.reference).toBe(bodies[0]?.reference);
  });
});
