import { afterEach, describe, expect, it, vi } from "vitest";

import { POST as approvalPost } from "@/app/api/paystack/transfer-approval/route";
import { POST as webhookPost } from "@/app/api/paystack/webhook/route";
import { paystackSignature } from "@/lib/payments/paystack";

const rpcCalls = vi.hoisted(() => [] as { fn: string; args: Record<string, unknown> }[]);
const deleted = vi.hoisted(() => [] as string[]);
const clientUp = vi.hoisted(() => ({ value: true }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => {
    if (!clientUp.value) return null;
    return {
      from: () => ({
        insert: async () => ({ error: null }),
        delete: () => ({
          eq: () => ({
            eq: async (_column: string, id: string) => {
              deleted.push(String(id));
              return { error: null };
            },
          }),
        }),
      }),
      rpc: async (fn: string, args: Record<string, unknown>) => {
        rpcCalls.push({ fn, args });
        if (fn === "apply_transfer_result") return { data: null, error: { message: "db down" } };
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
  clientUp.value = true;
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
    vi.stubEnv("PAYSTACK_SECRET_KEY", secret);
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
});

describe("transfer approval route", () => {
  it("approves Paystack's nested body and alerts on an unparseable body", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", secret);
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
});
