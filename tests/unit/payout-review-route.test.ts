import { afterEach, describe, expect, it, vi } from "vitest";

import { POST as approvalPost } from "@/app/api/paystack/transfer-approval/route";
import { POST as webhookPost } from "@/app/api/paystack/webhook/route";
import { paystackSignature } from "@/lib/payments/paystack";

const rpcCalls = vi.hoisted(() => [] as { fn: string; args: Record<string, unknown> }[]);
const deleted = vi.hoisted(() => [] as string[]);
const inbox = vi.hoisted(() => new Set<string>());
const clientUp = vi.hoisted(() => ({ value: true }));
const expectedAmount = vi.hoisted(() => ({ value: null as number | null }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => {
    if (!clientUp.value) return null;
    return {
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
        if (fn === "apply_transfer_result") return { data: null, error: { message: "db down" } };
        if (fn === "transfer_expected_amount") return { data: expectedAmount.value, error: null };
        if (fn === "decide_transfer_approval" && args.p_reference === "po-mismatch") {
          return { data: { ok: false, status: 400 }, error: null };
        }
        return { data: { status: 200 }, error: null };
      },
    };
  },
  createClient: async () => ({ rpc: async () => ({ data: null, error: null }) }),
}));

const secret = "sk_test_unit_placeholder";

afterEach(() => {
  rpcCalls.length = 0;
  deleted.length = 0;
  inbox.clear();
  clientUp.value = true;
  expectedAmount.value = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("transfer webhook route", () => {
  it("verifies the transfer endpoint and does not keep the inbox row when apply fails", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(String(url));
      return new Response(
        JSON.stringify({ status: true, data: { status: "failed", reference: "po-route-1", amount: 40000 } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const body = JSON.stringify({
      event: "transfer.success",
      data: { id: 91, reference: "po-route-1", status: "success", amount: 40000 },
    });
    const res = await webhookPost(
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: { "x-paystack-signature": paystackSignature(body, secret) },
        body,
      }),
    );
    expect(urls.some((url) => url.includes("/transfer/verify/"))).toBe(true);
    expect(urls.some((url) => url.includes("/transaction/verify/"))).toBe(false);
    const applied = rpcCalls.find((call) => call.fn === "apply_transfer_result");
    expect(applied?.args.p_outcome).toBe("failed");
    expect(res.status).toBe(503);
    expect(deleted.length).toBeGreaterThan(0);
  });

  it("drops the inbox row when transfer verify throws so Paystack's retry is processed once", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      if (calls === 1) throw new Error("paystack down");
      return new Response(
        JSON.stringify({ status: true, data: { status: "failed", reference: "po-retry", amount: 40000 } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const body = JSON.stringify({
      event: "transfer.failed",
      data: { id: 92, reference: "po-retry", status: "failed", amount: 40000 },
    });
    const request = () =>
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: { "x-paystack-signature": paystackSignature(body, secret) },
        body,
      });
    const first = await webhookPost(request());
    expect(first.status).toBe(503);
    expect(deleted.length).toBeGreaterThan(0);
    const second = await webhookPost(request());
    expect(await second.json()).not.toMatchObject({ replay: true });
    expect(rpcCalls.filter((call) => call.fn === "apply_transfer_result")).toHaveLength(1);
  });

  it("does not mark a transfer sent when the verified amount differs from what we sent", async () => {
    expectedAmount.value = 40_000;
    vi.stubGlobal("fetch", async () =>
      new Response(
        JSON.stringify({ status: true, data: { status: "success", reference: "po-amt", amount: 1, currency: "GHS" } }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const body = JSON.stringify({
      event: "transfer.success",
      data: { id: 93, reference: "po-amt", status: "success", amount: 1 },
    });
    const res = await webhookPost(
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: { "x-paystack-signature": paystackSignature(body, secret) },
        body,
      }),
    );
    expect(res.status).toBe(200);
    expect(rpcCalls.some((call) => call.fn === "hold_transfer_mismatch")).toBe(true);
    expect(rpcCalls.some((call) => call.fn === "apply_transfer_result" && call.args.p_outcome === "success")).toBe(false);
  });

  it("does not hold a transfer when Paystack's status is unrecognised and the amount matches", async () => {
    expectedAmount.value = 40_000;
    vi.stubGlobal("fetch", async () =>
      new Response(
        JSON.stringify({
          status: true,
          data: { status: "otp", reference: "po-otp", amount: 40_000, currency: "GHS" },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const body = JSON.stringify({
      event: "transfer.success",
      data: { id: 94, reference: "po-otp", status: "otp", amount: 40_000 },
    });
    const res = await webhookPost(
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: { "x-paystack-signature": paystackSignature(body, secret) },
        body,
      }),
    );
    expect(rpcCalls.some((call) => call.fn === "hold_transfer_mismatch")).toBe(false);
    expect(rpcCalls.some((call) => call.fn === "apply_transfer_result")).toBe(false);
    expect(res.status).toBe(503);
  });
});

describe("transfer approval route", () => {
  it("approves Paystack's nested body and alerts on an unparseable body", async () => {
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const body = JSON.stringify({
      event: "transferrequest.approval-required",
      data: { reference: "po-route-1", amount: 40000, recipient: { recipient_code: "RCP_test_momo" } },
    });
    const ok = await approvalPost(
      new Request("http://localhost/api/paystack/transfer-approval", { method: "POST", body }),
    );
    expect(ok.status).toBe(200);
    const decided = rpcCalls.find((call) => call.fn === "decide_transfer_approval");
    expect(decided?.args).toMatchObject({
      p_reference: "po-route-1",
      p_amount: 40000,
      p_recipient: "RCP_test_momo",
    });

    rpcCalls.length = 0;
    const bad = await approvalPost(
      new Request("http://localhost/api/paystack/transfer-approval", { method: "POST", body: "{" }),
    );
    expect(bad.status).not.toBe(200);
    expect(rpcCalls.some((call) => call.fn === "queue_transfer_approval_alert")).toBe(true);

    clientUp.value = false;
    const down = await approvalPost(
      new Request("http://localhost/api/paystack/transfer-approval", {
        method: "POST",
        body: JSON.stringify({ reference: "po-route-1", amount: 1, recipient: "RCP_x" }),
      }),
    );
    expect(down.status).toBe(503);
  });

  it("sends the owner one email when an approval does not match", async () => {
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    const body = JSON.stringify({
      data: { reference: "po-mismatch", amount: 40_000, recipient: { recipient_code: "RCP_test_momo" } },
    });
    const res = await approvalPost(
      new Request("http://localhost/api/paystack/transfer-approval", { method: "POST", body }),
    );
    expect(res.status).toBe(400);
    expect(rpcCalls.filter((call) => call.fn === "queue_transfer_approval_alert")).toHaveLength(0);
    expect(rpcCalls.filter((call) => call.fn === "decide_transfer_approval")).toHaveLength(1);
  });
});
