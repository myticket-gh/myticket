import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const rule = vi.hoisted(() => ({
  current: { ok: true, enabled: false } as { ok: boolean; enabled: boolean },
}));

vi.mock("@/lib/admin/payout-controls", () => ({
  loadPayoutSnapshot: async () => ({ ok: true, release_enabled: false, paused: false }),
  loadLimitAutoRule: async () => rule.current,
}));

function labelTexts(html: string): string[] {
  return [...html.matchAll(/<label\b[^>]*>([^<]*)<\/label>/g)].map((match) => match[1].trim());
}

async function renderRules(done?: string): Promise<string> {
  const { default: Page } = await import("@/app/admin/rules/page");
  const element = await Page({ searchParams: Promise.resolve({ done }) });
  return renderToStaticMarkup(createElement("div", null, element));
}

describe("016b automatic rules switch", () => {
  it("shows automatic limit approval with unique reason labels and the existing payout switches", async () => {
    rule.current = { ok: true, enabled: false };
    const html = await renderRules();
    const labels = labelTexts(html);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual([
      "Reason for turning payout release on",
      "Reason for turning payout release off",
      "Reason for pausing all payouts",
      "Reason for resuming payouts",
      "Reason for turning automatic limit approval on",
      "Reason for turning automatic limit approval off",
    ]);
    expect(html).toContain('id="limit-auto-on-reason"');
    expect(html).toContain('id="limit-auto-off-reason"');
    expect(html).toContain("Automatic limit approval is off.");
    expect(html).toContain("Turn automatic limit approval on");
    expect(html).toContain("Turn payout release on");
    expect(html).toContain("Pause all payouts");
    expect(html).toContain("min-height:44px");
    expect(html).toContain("var(--surface)");
    expect(html).toContain("var(--ink)");
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(html.toLowerCase()).not.toContain("passkey");
  });

  it("shows the rule on, and keeps the written-reason and authenticator errors", async () => {
    rule.current = { ok: true, enabled: true };
    const on = await renderRules();
    expect(on).toContain("Automatic limit approval is on.");
    rule.current = { ok: true, enabled: false };
    const reason = await renderRules("reason_required");
    expect(reason).toContain("A written reason is required.");
    const mfa = await renderRules("mfa_required");
    expect(mfa).toContain("Use your authenticator app, then try again.");
    const forbidden = await renderRules("forbidden");
    expect(forbidden).toContain("Only the owner can change this.");
  });

  it("posts the new switch through the existing rules route, after the authenticator check", () => {
    const page = readFileSync("src/app/admin/rules/page.tsx", "utf8");
    const route = readFileSync("src/app/api/admin/payout-rules/route.ts", "utf8");
    expect(page).toContain("loadLimitAutoRule");
    expect(route.indexOf("limit_auto_on")).toBeGreaterThan(route.indexOf("needsAdminAal2"));
    expect(route).toContain("set_limit_auto_approve_enabled");
    expect(route).toContain("limit_auto_off");
    expect(route).not.toContain("PAYOUT_RELEASE_ENABLED");
  });
});
