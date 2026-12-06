import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { config, middleware } from "@/middleware";

const REFUND = "12121212-1212-1212-1212-121212121212";
const SUBMISSION = "34343434-3434-3434-3434-343434343434";

const { getUser, snapshot, attention, balance } = vi.hoisted(() => ({
  getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
  snapshot: {
    current: {
      ok: true,
      sent_today_pesewas: 12_500,
      transfers: [
        {
          reference: "po-ada",
          status: "scheduled",
          amount_pesewas: 40_000,
          organizer: "Ada Events",
          organizer_id: "44444444-4444-4444-4444-444444444444",
          event_id: "66666666-6666-6666-6666-666666666666",
          event_title: "Accra Night",
        },
      ],
      in_review: [],
      freezes: [],
    } as Record<string, unknown>,
  },
  attention: {
    current: {
      ok: true,
      refunds: [
        {
          refund_id: "12121212-1212-1212-1212-121212121212",
          event_title: "Example Night",
          buyer_name: "Ama Mensah",
          amount_pesewas: 10_000,
          link: "none",
        },
      ],
      submissions: [
        {
          submission_id: "34343434-3434-3434-3434-343434343434",
          network: "mtn",
          phone_masked: "•••4567",
          account_name: "Ama Mensah",
          order_name: "Ama Mensah",
          name_matches: true,
          amount_pesewas: 10_000,
          status: "submitted",
        },
      ],
    } as Record<string, unknown> | null,
  },
  balance: {
    current: {
      ok: true,
      state: "low",
      balance_pesewas: 1_000,
      held_pesewas: 50_000,
      open_refund_pesewas: 10_000,
      hold_active: true,
      stale: false,
    } as Record<string, unknown> | null,
  },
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
  loadRefundAttention: async () => attention.current,
  loadPaystackBalance: async () => balance.current,
}));

afterEach(() => {
  getUser.mockClear();
  vi.unstubAllEnvs();
});

function labelTexts(html: string): string[] {
  return [...html.matchAll(/<label\b[^>]*>([^<]*)<\/label>/g)].map((match) => match[1].trim());
}

function visibleMarkup(html: string): string {
  return html.replace(/<input\b[^>]*\btype="hidden"[^>]*>/gi, "");
}

function middlewareMatches(pathname: string): boolean {
  const pattern = config.matcher[0];
  if (typeof pattern !== "string") return true;
  return new RegExp(`^${pattern}$`).test(pathname);
}

async function renderPayouts(): Promise<string> {
  const { default: Page } = await import("@/app/admin/payouts/page");
  const element = await Page({ searchParams: Promise.resolve({}) });
  return renderToStaticMarkup(createElement("div", null, element));
}

describe("015b admin payouts", () => {
  it("shows the low balance with the held and open-refund figures", async () => {
    const html = await renderPayouts();
    expect(html).toContain('role="alert"');
    expect(html).toContain("Paystack balance");
    expect(html).toContain("GH¢\u00a010.00");
    expect(html).toContain("GH¢\u00a0500.00");
    expect(html).toContain("GH¢\u00a0100.00");
    expect(html).not.toContain("Clear balance hold");
    expect(html).not.toContain("balance-hold-clear");
  });

  it("says the check failed today when the day's attempts are capped", async () => {
    balance.current = {
      ok: true,
      state: "failed",
      balance_pesewas: null,
      held_pesewas: 50_000,
      open_refund_pesewas: 10_000,
      stale: false,
    };
    const html = await renderPayouts();
    expect(html).toContain("check failed today");
    expect(html).not.toContain("Paystack balance is fine");
    expect(html).not.toContain("Clear balance hold");
    balance.current = {
      ok: true,
      state: "low",
      balance_pesewas: 1_000,
      held_pesewas: 50_000,
      open_refund_pesewas: 10_000,
      hold_active: true,
      stale: false,
    };
  });

  it("shows an unknown balance as unknown", async () => {
    balance.current = {
      ok: true,
      state: "unknown",
      balance_pesewas: null,
      held_pesewas: 50_000,
      open_refund_pesewas: 10_000,
      hold_active: false,
      stale: false,
    };
    const html = await renderPayouts();
    expect(html).toContain("Paystack balance is unknown");
    expect(html).not.toContain("Paystack balance is fine");
    expect(html).not.toContain("Clear balance hold");
    balance.current = {
      ok: true,
      state: "low",
      balance_pesewas: 1_000,
      held_pesewas: 50_000,
      open_refund_pesewas: 10_000,
      hold_active: true,
      stale: false,
    };
  });

  it("lists a Paystack-refused refund and submitted details without a raw id", async () => {
    const html = await renderPayouts();
    const visible = visibleMarkup(html);
    expect(html).toContain("Send details link");
    expect(html).toContain("Example Night");
    expect(html).toContain("Ama Mensah");
    expect(html).toContain("•••4567");
    expect(html).toContain("MTN");
    expect(html).toContain("Name matches the order");
    expect(html).toContain("compared with the name on the order");
    expect(html).toContain("Approve");
    expect(html).toContain("Reject");
    expect(visible).not.toContain(REFUND);
    expect(visible).not.toContain(SUBMISSION);
  });

  it("uses a distinct reason label on every payout form", async () => {
    const html = await renderPayouts();
    const reasons = labelTexts(html).filter((label) => /reason/i.test(label));
    expect(reasons.length).toBeGreaterThan(1);
    expect(reasons).not.toContain("Reason");
    expect(new Set(reasons).size).toBe(reasons.length);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("015b refund-details middleware", () => {
  it("does not call Supabase auth for the buyer link, and still does for admin", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    await middleware(new NextRequest("http://127.0.0.1/refund-details/abc"));
    await middleware(new NextRequest("http://127.0.0.1/refund-details/abc/open"));
    expect(getUser).not.toHaveBeenCalled();
    await middleware(new NextRequest("http://127.0.0.1/admin/payouts"));
    expect(getUser).toHaveBeenCalled();
  });

  it("keeps the buyer link out of the middleware matcher", () => {
    expect({
      link: middlewareMatches("/refund-details/abc"),
      open: middlewareMatches("/refund-details/abc/open"),
      admin: middlewareMatches("/admin/payouts"),
    }).toEqual({
      link: false,
      open: false,
      admin: true,
    });
  });
});
