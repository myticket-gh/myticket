import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const ORG = "44444444-4444-4444-4444-444444444444";
const EVENT = "66666666-6666-6666-6666-666666666666";

const { snapshot } = vi.hoisted(() => ({
  snapshot: {
    current: null as Record<string, unknown> | null,
  },
}));

function payoutSnapshot(): Record<string, unknown> {
  return {
    ok: true,
    sent_today_pesewas: 0,
    transfers: [
      {
        reference: "po-ada",
        status: "scheduled",
        amount_pesewas: 40_000,
        organizer: "Ada Events",
        organizer_id: ORG,
        event_id: EVENT,
        event_title: "Accra Night",
      },
    ],
    in_review: [],
    freezes: [
      {
        organizer_id: ORG,
        event_id: EVENT,
        organizer: "Ada Events",
        event_title: "Accra Night",
        source: "system",
      },
    ],
  };
}

vi.mock("@/lib/admin/payout-controls", () => ({
  loadPayoutSnapshot: async () => snapshot.current,
  loadRefundAttention: async () => ({ ok: true, refunds: [], submissions: [] }),
  loadPaystackBalance: async () => ({ ok: true, state: "none" }),
}));

function labelPairs(html: string): { id: string; text: string }[] {
  return [...html.matchAll(/<label\b[^>]*for="([^"]+)"[^>]*>([^<]*)<\/label>/g)].map((match) => ({
    id: match[1],
    text: match[2].trim(),
  }));
}

async function renderPayouts(done?: string): Promise<string> {
  snapshot.current = payoutSnapshot();
  const { default: Page } = await import("@/app/admin/payouts/page");
  const element = await Page({ searchParams: Promise.resolve(done ? { done } : {}) });
  return renderToStaticMarkup(createElement("div", null, element));
}

describe("018 admin payout pause and name check", () => {
  it("shows the system pause and a name-check form with unique labels and 44px targets", async () => {
    const html = await renderPayouts();
    expect(html).toContain("Paused automatically: daily report limit reached");
    expect(html).toContain("Unfreeze event Accra Night");
    const labels = labelPairs(html);
    const texts = labels.map((label) => label.text);
    const ids = labels.map((label) => label.id);
    expect(new Set(texts).size).toBe(texts.length);
    expect(new Set(ids).size).toBe(ids.length);
    expect(texts).toEqual(
      expect.arrayContaining([
        "Organiser for the Ghana Card name check",
        "The name matches",
        "The name does not match",
        "Reason for recording the name check",
      ]),
    );
    expect(ids).toEqual(
      expect.arrayContaining([
        "name-check-organiser",
        "name-check-matches",
        "name-check-differs",
        "name-check-reason",
      ]),
    );
    const button = html.match(/<button[^>]*>Record the name check<\/button>/);
    expect(button?.[0]).toContain("min-height:44px");
    expect(html).toContain("<fieldset");
    expect(html).toContain("<legend>Does the name match?</legend>");
    expect(html).toContain('name="name_matches"');
    expect(html).toContain('action="/api/admin/name-check"');
    expect(html).toContain("min-width:0");
    expect(html).toContain("font-size:16px");
    expect(html).toContain("overflow-wrap:anywhere");
    expect(html).toContain("var(--surface)");
    expect(html).toContain("var(--ink)");
    expect(existsSync("src/app/api/admin/name-check/route.ts")).toBe(true);
    const route = readFileSync("src/app/api/admin/name-check/route.ts", "utf8");
    expect(route).toContain("record_organizer_name_check");
    expect(route).not.toContain("paystack");
    const middleware = readFileSync("src/middleware.ts", "utf8");
    expect(middleware).toContain('pathname.startsWith("/admin")');
    expect(middleware).toContain('pathname === "/admin/limits"');
    expect(middleware).not.toContain('pathname === "/admin/payouts"');
  });

  it("shows reason_required, mfa_required, and forbidden like the rules page", async () => {
    const reason = await renderPayouts("reason_required");
    const mfa = await renderPayouts("mfa_required");
    const forbidden = await renderPayouts("forbidden");
    expect(reason).toContain("A written reason is required.");
    expect(mfa).toContain("Use your authenticator app, then try again.");
    expect(forbidden).toContain("Only the owner can change payout holds.");
    expect(reason).toContain('id="admin-payout-notice"');
    expect(reason).toContain('aria-describedby="admin-payout-notice"');
    expect(reason).toContain('id="name-check-reason"');
    const nameRequired = await renderPayouts("name_required");
    expect(nameRequired).toContain("aria-describedby=\"admin-payout-notice\"");
    expect(mfa).toContain("aria-describedby=\"admin-payout-notice\"");
    expect(forbidden).toContain("aria-describedby=\"admin-payout-notice\"");
    const checked = await renderPayouts("name_checked");
    expect(checked).not.toContain("aria-describedby=\"admin-payout-notice\"");
  });

  it("hides the name-check form when no organiser is listed", async () => {
    snapshot.current = {
      ok: true,
      sent_today_pesewas: 0,
      transfers: [],
      in_review: [],
      freezes: [],
    };
    const { default: Page } = await import("@/app/admin/payouts/page");
    const element = await Page({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(createElement("div", null, element));
    expect(html).toContain("No organiser is listed here yet.");
    expect(html).not.toContain('action="/api/admin/name-check"');
  });
});
