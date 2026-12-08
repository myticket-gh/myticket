import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { settleStuckTransfers } from "@/lib/payments/send-transfers";
import { config, middleware } from "@/middleware";

const secret = "sk_test_unit_placeholder";
const ADA = "44444444-4444-4444-4444-444444444444";
const ADA_EVENT = "66666666-6666-6666-6666-666666666666";
const KOJO = "55555555-5555-5555-5555-555555555555";
const NAA = "77777777-7777-7777-7777-777777777777";
const KOFI = "88888888-8888-8888-8888-888888888888";
const YAW = "99999999-9999-9999-9999-999999999999";

const { getUser, snapshot } = vi.hoisted(() => ({
  getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
  snapshot: { current: null as Record<string, unknown> | null },
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser,
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: "aal1" }, error: null }),
        listFactors: async () => ({ data: { totp: [] }, error: null }),
      },
    },
    rpc: async () => ({ data: false, error: null }),
  }),
}));

vi.mock("@/lib/admin/payout-controls", () => ({
  loadPayoutSnapshot: async () => snapshot.current,
  loadRefundAttention: async () => null,
  loadPaystackBalance: async () => null,
}));

afterEach(() => {
  getUser.mockClear();
  snapshot.current = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function payoutSnapshot(): Record<string, unknown> {
  return {
    ok: true,
    sent_today_pesewas: 12_500,
    transfers: [
      {
        reference: "po-ada",
        status: "scheduled",
        amount_pesewas: 40_000,
        organizer: "Ada Events",
        organizer_id: ADA,
        event_id: ADA_EVENT,
        event_title: "Accra Night",
      },
      {
        reference: "po-yaw",
        status: "needs_attention",
        amount_pesewas: 20_000,
        organizer: "Yaw Night",
        organizer_id: YAW,
        event_id: null,
        event_title: null,
      },
      {
        reference: "po-kojo",
        status: "scheduled",
        amount_pesewas: 15_000,
        organizer: "Kojo Live",
        organizer_id: KOJO,
        event_id: null,
        event_title: null,
      },
    ],
    in_review: [
      {
        event_id: null,
        amount_pesewas: 10_000,
        organizer: "Kofi Shows",
        organizer_id: KOFI,
        event_title: null,
      },
    ],
    freezes: [
      { organizer_id: KOJO, event_id: null, organizer: "Kojo Live", event_title: null },
      { organizer_id: NAA, event_id: null, organizer: "Naa Lights", event_title: null },
    ],
  };
}

async function renderPayouts(): Promise<string> {
  snapshot.current = payoutSnapshot();
  const { default: Page } = await import("@/app/admin/payouts/page");
  const element = await Page({ searchParams: Promise.resolve({}) });
  return renderToStaticMarkup(createElement("div", null, element));
}

function buttons(html: string): { text: string; className: string }[] {
  return [...html.matchAll(/<button\b([^>]*)>(.*?)<\/button>/g)].map((match) => ({
    className: /class="([^"]*)"/.exec(match[1])?.[1] ?? "",
    text: match[2].replace(/<[^>]+>/g, "").trim(),
  }));
}

function visibleMarkup(html: string): string {
  return html.replace(/<input\b[^>]*\btype="hidden"[^>]*>/gi, "");
}

function middlewareMatches(pathname: string): boolean {
  const pattern = config.matcher[0];
  if (typeof pattern !== "string") return true;
  return new RegExp(`^${pattern}$`).test(pathname);
}

describe("015a payout leftovers", () => {
  it("says today's transfers with the cedis amounts", async () => {
    const html = await renderPayouts();
    expect(html).toContain("Today&#x27;s transfers: GH¢\u00a0125.00 of GH¢\u00a0500,000.00");
    expect(html).not.toContain("transfer use");
  });

  it("freezes and unfreezes from the payout row without a typed id", async () => {
    const html = await renderPayouts();
    const labels = buttons(html);
    const text = labels.map((button) => button.text);
    const freezeButtons = labels.filter((button) => button.text.startsWith("Freeze"));
    const visible = visibleMarkup(html);
    expect(text).toEqual(expect.arrayContaining([
      "Freeze organiser Ada Events",
      "Freeze event Accra Night",
      "Freeze organiser Yaw Night",
      "Freeze organiser Kofi Shows",
      "Unfreeze organiser Kojo Live",
      "Unfreeze organiser Naa Lights",
      "Release hold",
    ]));
    expect(text).not.toContain("Freeze organiser Kojo Live");
    expect(freezeButtons.every((button) => button.className.split(/\s+/).includes("btn"))).toBe(true);
    expect(labels.find((button) => button.text === "Unfreeze organiser Naa Lights")?.className.split(/\s+/)).toContain("btn");
    expect(html).toContain('name="reason"');
    expect(visible).not.toContain(ADA);
    expect(visible).not.toContain(ADA_EVENT);
    expect(visible).not.toContain(KOJO);
    expect(visible).not.toContain(NAA);
    expect(visible).not.toContain(KOFI);
    expect(visible).not.toContain(YAW);
    expect(html).not.toMatch(/<input(?![^>]*\btype="hidden")[^>]*\bname="organizer_id"/);
    expect(html).not.toMatch(/<input(?![^>]*\btype="hidden")[^>]*\bname="event_id"/);
  });

  it("counts an unrecognised Paystack status as one stuck failure and does not hold it", async () => {
    vi.stubEnv("PAYOUT_RELEASE_ENABLED", "true");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", secret);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            status: true,
            data: { status: "otp", reference: "po-otp", amount: 40_000, currency: "GHS" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );
    const noteFailure = vi.fn(async () => undefined);
    const hold = vi.fn(async () => undefined);
    const apply = vi.fn(async () => undefined);
    const result = await settleStuckTransfers({
      list: async () => [{ reference: "po-otp", amountPesewas: 40_000 }],
      noteFailure,
      hold,
      apply,
    });
    expect(result.settled).toBe(0);
    expect(hold).not.toHaveBeenCalled();
    expect(noteFailure).toHaveBeenCalledTimes(1);
    expect(noteFailure).toHaveBeenCalledWith("po-otp");
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not call Supabase auth for internal cron routes, and still does for admin", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    await middleware(new NextRequest("http://127.0.0.1/api/internal/minute-worker", { method: "POST" }));
    await middleware(new NextRequest("http://127.0.0.1/api/internal/payout-send", { method: "POST" }));
    expect(getUser).not.toHaveBeenCalled();
    await middleware(new NextRequest("http://127.0.0.1/admin/payouts"));
    expect(getUser).toHaveBeenCalled();
  });

  it("keeps internal cron paths out of the middleware matcher and leaves other routes in it", () => {
    expect({
      minute: middlewareMatches("/api/internal/minute-worker"),
      payoutSend: middlewareMatches("/api/internal/payout-send"),
      admin: middlewareMatches("/admin/payouts"),
      webhook: middlewareMatches("/api/paystack/webhook"),
    }).toEqual({
      minute: false,
      payoutSend: false,
      admin: true,
      webhook: true,
    });
  });
});
