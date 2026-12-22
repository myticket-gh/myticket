import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/paystack/webhook/route";
import { paystackSignature } from "@/lib/payments/paystack";

const secret = "sk_test_unit_placeholder";
const inbox = vi.hoisted(() => new Set<string>());
const deleted = vi.hoisted(() => [] as string[]);
const rpcCalls = vi.hoisted(() => [] as { fn: string; args: Record<string, unknown> }[]);

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from: () => ({
      insert: async (row: { provider_event_id?: string }) => {
        const id = String(row.provider_event_id ?? "");
        if (inbox.has(id)) return { error: { code: "23505", message: "duplicate" } };
        inbox.add(id);
        return { error: null };
      },
      delete: () => ({
        eq: () => ({
          eq: async (_column: string, id: string) => {
            inbox.delete(String(id));
            deleted.push(String(id));
            return { error: null };
          },
        }),
      }),
    }),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === "mark_order_paid") return { data: { ok: true, result: "issued" }, error: null };
      return { data: { ok: true }, error: null };
    },
  }),
  createClient: async () => ({ rpc: async () => ({ data: null, error: null }) }),
}));

afterEach(() => {
  inbox.clear();
  deleted.length = 0;
  rpcCalls.length = 0;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function chargeBody(id: number, reference: string) {
  return JSON.stringify({
    event: "charge.success",
    data: { id, reference, status: "success", amount: 2500 },
  });
}

async function postCharge(body: string) {
  return POST(
    new Request("http://localhost/api/paystack/webhook", {
      method: "POST",
      headers: { "x-paystack-signature": paystackSignature(body, secret) },
      body,
    }),
  );
}

describe("charge.success webhook retry", () => {
  it("returns 503 and drops the inbox row when verify fails transiently, then processes the retry", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");

    let verifyCalls = 0;
    vi.stubGlobal("fetch", (async (url: string) => {
      if (String(url).includes("/transaction/verify/")) {
        verifyCalls += 1;
        if (verifyCalls === 1) {
          return new Response("upstream unavailable", { status: 503 });
        }
        return new Response(
          JSON.stringify({
            data: { status: "success", amount: 2500, currency: "GHS", reference: "mt_retry" },
          }),
          { status: 200 },
        );
      }
      return new Response("unexpected", { status: 500 });
    }) as typeof fetch);

    const body = chargeBody(501, "mt_retry");
    const first = await postCharge(body);
    expect(first.status).toBe(503);
    expect(deleted.length).toBeGreaterThan(0);
    expect(inbox.size).toBe(0);
    expect(rpcCalls.some((call) => call.fn === "mark_order_paid")).toBe(false);

    const second = await postCharge(body);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ result: "issued" });
    expect(rpcCalls.some((call) => call.fn === "mark_order_paid")).toBe(true);
  });

  it("returns 503 when verify throws, then accepts the next delivery", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");

    let verifyCalls = 0;
    vi.stubGlobal("fetch", (async (url: string) => {
      if (String(url).includes("/transaction/verify/")) {
        verifyCalls += 1;
        if (verifyCalls === 1) throw new Error("timeout");
        return new Response(
          JSON.stringify({
            data: { status: "success", amount: 2500, currency: "GHS", reference: "mt_timeout" },
          }),
          { status: 200 },
        );
      }
      return new Response("unexpected", { status: 500 });
    }) as typeof fetch);

    const body = chargeBody(502, "mt_timeout");
    const first = await postCharge(body);
    expect(first.status).toBe(503);
    expect(inbox.size).toBe(0);

    const second = await postCharge(body);
    expect(second.status).toBe(200);
    expect(rpcCalls.filter((call) => call.fn === "mark_order_paid")).toHaveLength(1);
  });

  it("short-circuits a duplicate charge.success after the first delivery is processed", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");

    vi.stubGlobal("fetch", (async (url: string) => {
      if (String(url).includes("/transaction/verify/")) {
        return new Response(
          JSON.stringify({
            data: { status: "success", amount: 2500, currency: "GHS", reference: "mt_dup" },
          }),
          { status: 200 },
        );
      }
      return new Response("unexpected", { status: 500 });
    }) as typeof fetch);

    const body = chargeBody(503, "mt_dup");
    const first = await postCharge(body);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ result: "issued" });

    const second = await postCharge(body);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ replay: true });
    expect(rpcCalls.filter((call) => call.fn === "mark_order_paid")).toHaveLength(1);
  });
});
