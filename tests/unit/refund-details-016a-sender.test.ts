import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SupabaseDbClient } from "@/lib/supabase/server";

type RpcCall = { fn: string; args?: Record<string, unknown> };

type RpcClient = {
  calls: RpcCall[];
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data?: unknown; error?: { message?: string } | null }>;
};

type SenderModule = {
  isRefundDetailsSendEnabled: () => boolean;
  deliverRefundDetailsNotices: (client: SupabaseDbClient, fetchImpl?: typeof fetch) => Promise<void>;
};

async function loadSender(): Promise<SenderModule | null> {
  try {
    return await import("@/lib/refund-details/deliver");
  } catch {
    return null;
  }
}

function client(rows: unknown[] = []): RpcClient {
  const calls: RpcCall[] = [];
  return {
    calls,
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      if (fn === "claim_refund_details_outbox") return { data: rows, error: null };
      return { data: null, error: null };
    },
  };
}

function deliverClient(mock: RpcClient): SupabaseDbClient {
  return mock as unknown as SupabaseDbClient;
}

const emailRow = {
  id: "11111111-1111-1111-1111-111111111111",
  template_id: "refund_details_link",
  payload: { to: "buyer@example.test", subject: "Send a new Mobile Money number", text: "notice" },
};

const whatsappRow = {
  id: "22222222-2222-2222-2222-222222222222",
  template_id: "refund_details_whatsapp",
  payload: { to: "+233200000000", text: "notice" },
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("016a refund-details sender switch", () => {
  it("stays off for unset, empty, false, 0 and any other value, with no rpc and no fetch", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    const fetches: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      fetches.push(String(input));
      return new Response("{}", { status: 200 });
    };
    for (const value of [undefined, "", "false", "0", "yes", "off"]) {
      if (value === undefined) delete process.env.REFUND_DETAILS_SEND_ENABLED;
      else vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", value);
      vi.stubEnv("RESEND_API_KEY", "re_" + "test_example");
      vi.stubEnv("RESEND_FROM", "tickets@example.test");
      vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "EAAG" + "testtoken");
      vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "100000000000001");
      const rpc = client([emailRow, whatsappRow]);
      await sender.deliverRefundDetailsNotices(deliverClient(rpc), fetchImpl);
      expect(rpc.calls).toEqual([]);
      expect(fetches).toEqual([]);
      expect(sender.isRefundDetailsSendEnabled()).toBe(false);
    }
  });

  it("treats true and 1 as on, trimmed and case-insensitive", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    for (const value of ["true", "TRUE", " 1 ", "True"]) {
      vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", value);
      expect(sender.isRefundDetailsSendEnabled()).toBe(true);
    }
  });

  it("skips a channel whose credentials are incomplete and still runs the other", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "EAAG" + "testtoken");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "100000000000001");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM", "tickets@example.test");
    const rpc = client([whatsappRow]);
    const urls: string[] = [];
    await sender.deliverRefundDetailsNotices(deliverClient(rpc), async (input) => {
      urls.push(String(input));
      return new Response("{}", { status: 200 });
    });
    expect(rpc.calls.filter((call) => call.fn === "claim_refund_details_outbox").map((call) => call.args?.p_channel)).toEqual(["whatsapp"]);
    expect(urls.some((url) => url.includes("api.resend.com"))).toBe(false);
    expect(urls.some((url) => url.includes("graph.facebook.com"))).toBe(true);

    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("RESEND_API_KEY", "re_" + "test_example");
    const mail = client([emailRow]);
    await sender.deliverRefundDetailsNotices(deliverClient(mail), async () => new Response("{}", { status: 200 }));
    expect(mail.calls.filter((call) => call.fn === "claim_refund_details_outbox").map((call) => call.args?.p_channel)).toEqual(["email"]);
  });

  it("claims five rows, posts the provider, and finishes ok or with a safe error name", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    vi.stubEnv("RESEND_API_KEY", "re_" + "test_example");
    vi.stubEnv("RESEND_FROM", "tickets@example.test");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "");

    const okRpc = client([emailRow]);
    let posted = "";
    await sender.deliverRefundDetailsNotices(deliverClient(okRpc), async (_input, init) => {
      posted = String(init?.body ?? "");
      return new Response(JSON.stringify({ name: "ignored" }), { status: 200 });
    });
    expect(okRpc.calls[0]).toMatchObject({
      fn: "claim_refund_details_outbox",
      args: { p_channel: "email", p_limit: 5 },
    });
    expect(String(okRpc.calls[0]?.args?.p_owner ?? "").length).toBeGreaterThanOrEqual(8);
    const body = JSON.parse(posted) as { to?: string[]; subject?: string; text?: string };
    expect(body.subject).toBe("Send a new Mobile Money number");
    expect(body.text).toBe("notice");
    expect(body.to).toEqual(["buyer@example.test"]);
    expect(okRpc.calls[1]).toMatchObject({
      fn: "finish_refund_details_outbox",
      args: { p_ok: true, p_id: emailRow.id },
    });

    const bad = client([emailRow]);
    await sender.deliverRefundDetailsNotices(deliverClient(bad), async () => {
      return new Response(JSON.stringify({ name: "validation_error", message: "hidden" }), { status: 422 });
    });
    expect(bad.calls[1]?.args).toMatchObject({ p_ok: false, p_error: "422 validation_error" });

    const thrown = client([emailRow]);
    await sender.deliverRefundDetailsNotices(deliverClient(thrown), async () => {
      const error = new Error("hidden detail");
      error.name = "TypeError";
      throw error;
    });
    expect(thrown.calls[1]?.args).toMatchObject({ p_ok: false, p_error: "send_exception TypeError" });
  });

  it("sends WhatsApp as a free-form text message and does not log the payload", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    const source = readFileSync("src/lib/refund-details/deliver.ts", "utf8");
    expect(source).not.toMatch(/console\./);
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM", "");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "EAAG" + "testtoken");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "100000000000001");
    const rpc = client([whatsappRow]);
    let posted = "";
    let url = "";
    await sender.deliverRefundDetailsNotices(deliverClient(rpc), async (input, init) => {
      url = String(input);
      posted = String(init?.body ?? "");
      return new Response("{}", { status: 200 });
    });
    expect(url).toBe("https://graph.facebook.com/v21.0/100000000000001/messages");
    const body = JSON.parse(posted) as { type?: string; text?: { body?: string }; to?: string };
    expect(body.type).toBe("text");
    expect(body.text?.body).toBe("notice");
    expect(body.to).toBe("233200000000");
    expect(rpc.calls[1]?.args).toMatchObject({ p_ok: true });
  });

  it("does not store a 32-hex provider name in the finish error", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    const token = `a${randomBytes(16).toString("hex").slice(1)}`;
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    vi.stubEnv("RESEND_API_KEY", "re_" + "test_example");
    vi.stubEnv("RESEND_FROM", "tickets@example.test");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "EAAG" + "testtoken");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "100000000000001");

    const email = client([emailRow]);
    await sender.deliverRefundDetailsNotices(deliverClient(email), async (input) => {
      if (String(input).includes("graph.facebook.com")) return new Response("{}", { status: 200 });
      return new Response(JSON.stringify({ name: token }), { status: 422 });
    });
    const emailError = String(email.calls.find((call) => call.fn === "finish_refund_details_outbox")?.args?.p_error ?? "");
    expect(emailError).toBe("422 resend_error");
    expect(emailError.includes(token)).toBe(false);

    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM", "");
    const whatsapp = client([whatsappRow]);
    await sender.deliverRefundDetailsNotices(deliverClient(whatsapp), async (input) => {
      if (!String(input).includes("graph.facebook.com")) return new Response("{}", { status: 200 });
      return new Response(JSON.stringify({ error: { type: token } }), { status: 400 });
    });
    const whatsappError = String(whatsapp.calls.find((call) => call.fn === "finish_refund_details_outbox")?.args?.p_error ?? "");
    expect(whatsappError).toBe("400 graph_error");
    expect(whatsappError.includes(token)).toBe(false);
  });

  it("aborts a provider call after 8 seconds and records the exception name only", async () => {
    const sender = await loadSender();
    expect(sender).not.toBeNull();
    if (!sender) return;
    const token = `b${randomBytes(16).toString("hex").slice(1)}`;
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("REFUND_DETAILS_SEND_ENABLED", "true");
    vi.stubEnv("RESEND_API_KEY", "re_" + "test_example");
    vi.stubEnv("RESEND_FROM", "tickets@example.test");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "");
    const rpc = client([emailRow]);
    let signal: AbortSignal | null = null;
    await sender.deliverRefundDetailsNotices(deliverClient(rpc), async (_input, init) => {
      signal = init?.signal ?? null;
      const error = new Error(token);
      error.name = "TimeoutError";
      throw error;
    });
    expect(signal).toBeInstanceOf(AbortSignal);
    const recorded = String(rpc.calls[1]?.args?.p_error ?? "");
    expect(recorded).toBe("send_exception TimeoutError");
    expect(recorded.includes(token)).toBe(false);
  });
});
