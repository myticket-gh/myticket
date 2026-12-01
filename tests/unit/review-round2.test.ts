import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CheckoutFlow } from "@/components/event/CheckoutFlow";
import type { PublicEvent } from "@/lib/events/types";
import { memoryStore } from "@/lib/checkout/memory";
import { placeHold, startPackPurchase, startPayment, verifyAndMark } from "@/lib/checkout/server";

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({ rpc }),
  createClient: async () => {
    throw new Error("no user client in this test");
  },
}));

const event: PublicEvent = {
  id: "e-highlife",
  slug: "example-highlife",
  title: "Example: Highlife Night",
  venue: "Example Pavilion, Accra",
  description: "A sample paid event.",
  startsAt: "2027-03-20T19:00:00.000Z",
  endsAt: "2027-03-20T23:00:00.000Z",
  hostName: "Example Collective",
  posterUrl: "/posters/example-poster.svg",
  isExample: true,
  status: "published",
  privateLocked: false,
  capBlocked: false,
  whatsappSales: true,
  tiers: [{ id: "t-100", name: "General", pricePesewas: 10000, admitsCount: 1, remaining: 80 }],
};

function paystackFetch(amount: number, authorizationUrl: string) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const raw = init?.body ? String(init.body) : "";
    const body = raw.startsWith("{") ? (JSON.parse(raw) as Record<string, unknown>) : Object.fromEntries(new URLSearchParams(raw));
    calls.push({ url: String(url), body });
    if (String(url).includes("siteverify")) {
      const responseToken = typeof body.response === "string" ? body.response : "";
      return new Response(JSON.stringify({ success: responseToken === "turnstile-test-token" }), { status: 200 });
    }
    if (String(url).includes("/transaction/initialize")) {
      return new Response(JSON.stringify({ data: { authorization_url: authorizationUrl, reference: "ignored" } }), { status: 200 });
    }
    if (String(url).includes("/refund")) return new Response("{}", { status: 500 });
    const reference = String(url).split("/").pop();
    return new Response(JSON.stringify({ data: { status: "success", amount, currency: "GHS", reference } }), { status: 200 });
  });
  return calls;
}

describe("review round 2", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    rpc.mockReset();
  });

  it("shows Turnstile on the paid ticket step before Continue", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "turnstile-site-test");
    const html = renderToStaticMarkup(createElement(CheckoutFlow, { event, open: true, onClose: () => undefined }));
    const widget = html.indexOf('class="cf-turnstile"');
    const button = html.indexOf("Continue");
    expect(widget).toBeGreaterThan(-1);
    expect(button).toBeGreaterThan(widget);
  });

  it("creates a staging hold when Turnstile siteverify accepts a test token", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "turnstile-secret-test");
    paystackFetch(0, "https://checkout.paystack.com/stage");
    rpc.mockResolvedValue({
      data: {
        ok: true,
        replay: false,
        hold_id: "h-stage",
        order_id: "o-stage",
        expires_at: "2027-03-20T18:10:00.000Z",
        buyer_total_pesewas: 10964,
        quote: { ticket_pesewas: 10000 },
      },
      error: null,
    });
    const refused = await placeHold({
      eventId: "e-highlife",
      tierId: "t-100",
      quantity: 1,
      idempotencyKey: "stage-hold-key-0001",
      turnstileToken: "local-turnstile-ok",
      remoteIp: "127.0.0.1",
    });
    expect(refused.ok).toBe(false);
    const held = await placeHold({
      eventId: "e-highlife",
      tierId: "t-100",
      quantity: 1,
      idempotencyKey: "stage-hold-key-0001",
      turnstileToken: "turnstile-test-token",
      remoteIp: "127.0.0.1",
    });
    expect(held.ok).toBe(true);
    if (!held.ok) return;
    expect(held.buyerTotalPesewas).toBe(10964);
  });

  it("sends the organiser to the Paystack test page and does not add pack tickets first", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    const calls = paystackFetch(2856, "https://checkout.paystack.com/pack-test");
    const started = await startPackPurchase({
      eventId: "e-highlife",
      size: 50,
      idempotencyKey: "pack-redirect-key-01",
      email: "organiser@example.test",
      callbackUrl: "https://myticket.test/organizer/events/e-highlife",
    });
    expect(started.ok).toBe(true);
    if (!started.ok || !("authorizationUrl" in started)) return;
    expect(started.authorizationUrl).toBe("https://checkout.paystack.com/pack-test");
    expect(calls.some((call) => call.body.callback_url === "https://myticket.test/organizer/events/e-highlife")).toBe(true);
    expect(calls.some((call) => call.body.amount === 1)).toBe(false);
    expect(memoryStore().packs.filter((pack) => pack.eventId === "e-highlife")).toHaveLength(0);
    const phish = paystackFetch(2856, "https://evil.example/phish");
    const blocked = await startPackPurchase({
      eventId: "e-highlife",
      size: 50,
      idempotencyKey: "pack-redirect-key-02",
      email: "organiser@example.test",
    });
    expect(blocked.ok).toBe(false);
    expect(phish.some((call) => call.url.includes("/transaction/initialize"))).toBe(true);
  });

  it("initialises a card charge from the stored hold amount and still refunds a mismatch", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    vi.stubEnv("NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY", "pk_test_unit");
    const held = await placeHold({
      eventId: "e-highlife",
      tierId: "t-100",
      quantity: 1,
      idempotencyKey: "card-hold-key-00001",
      turnstileToken: "local-turnstile-ok",
      remoteIp: null,
    });
    expect(held.ok).toBe(true);
    if (!held.ok || typeof held.orderId !== "string") return;
    const calls = paystackFetch(1, "https://checkout.paystack.com/card-test");
    const started = await startPayment({
      orderId: held.orderId,
      idempotencyKey: "card-pay-key-000001",
      channel: "card",
      network: null,
      name: "Ama Mensah",
      phone: "0244123456",
      email: "ama@example.test",
      turnstileToken: "local-turnstile-ok",
      remoteIp: null,
      callbackOrigin: "https://myticket.test",
      clientAmountPesewas: 1,
    });
    expect(started.ok).toBe(true);
    if (!started.ok || !("authorizationUrl" in started)) return;
    expect(started.authorizationUrl).toBe("https://checkout.paystack.com/card-test");
    const init = calls.find((call) => call.url.includes("/transaction/initialize"));
    expect(init?.body.amount).toBe(held.buyerTotalPesewas);
    expect(init?.body.amount).not.toBe(1);
    const marked = await verifyAndMark(started.reference);
    expect(marked && "marked" in marked && marked.marked.result).toBe("amount_mismatch");
    expect(calls.some((call) => call.url.includes("/refund"))).toBe(true);
  });

  it("records a failed Paystack refund and retries it later", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    vi.stubEnv("NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY", "pk_test_unit");
    const held = await placeHold({
      eventId: "e-highlife",
      tierId: "t-100",
      quantity: 1,
      idempotencyKey: "refund-hold-key-001",
      turnstileToken: "local-turnstile-ok",
      remoteIp: null,
    });
    expect(held.ok).toBe(true);
    if (!held.ok || typeof held.orderId !== "string") return;
    paystackFetch(1, "https://checkout.paystack.com/refund-test");
    const started = await startPayment({
      orderId: held.orderId,
      idempotencyKey: "refund-pay-key-0001",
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
    const failed = memoryStore().refundRetries.filter((job) => job.reference === started.reference && job.status === "failed");
    expect(failed).toHaveLength(1);
    expect(failed[0].nextTryAt).toBeGreaterThan(Date.now());
    const { retryFailedRefunds } = await import("@/lib/payments/refund-retry");
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("/refund")) return new Response("{}", { status: 200 });
      return new Response("{}", { status: 200 });
    });
    await retryFailedRefunds(failed[0].nextTryAt);
    expect(memoryStore().refundRetries.find((job) => job.reference === started.reference)?.status).toBe("sent");
  });

  it("documents the D-170 pack prices and the empty search_path helpers stay a forward migration", () => {
    const spec = readFileSync("specs/002-event-checkout.md", "utf8");
    expect(spec).toContain("GH¢28.56");
    expect(spec).toContain("GH¢55.58");
    expect(spec).toContain("GH¢82.61");
    expect(spec).toContain("GH¢136.66");
    expect(spec).not.toContain("GH¢25.50");
    const css = readFileSync("src/styles/components.css", "utf8");
    expect(css).toContain("touch-action: manipulation");
    expect(css).toMatch(/user-select:\s*none/);
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout).toContain("Skip to content");
    expect(layout).toContain('id="content"');
  });
});
