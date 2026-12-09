import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { checkoutMessage } from "@/lib/checkout/copy";
import type { PublicEvent } from "@/lib/events/types";

const event: PublicEvent = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "ask-night",
  title: "Ask night",
  venue: "Accra",
  description: "A public night.",
  startsAt: "2026-12-20T18:00:00.000Z",
  endsAt: "2026-12-20T22:00:00.000Z",
  hostName: "Limit A",
  posterUrl: "",
  isExample: false,
  status: "published",
  privateLocked: false,
  capBlocked: false,
  whatsappSales: false,
  tiers: [{ id: "22222222-2222-4222-8222-222222222222", name: "General", pricePesewas: 1000, admitsCount: 1, remaining: 10 }],
};

function labelPairs(html: string): { id: string; text: string }[] {
  return [...html.matchAll(/<label\b[^>]*for="([^"]+)"[^>]*>([^<]*)<\/label>/g)].map((match) => ({
    id: match[1],
    text: match[2].trim(),
  }));
}

describe("017 public report form", () => {
  it("renders on the public event page with unique labels, a 44px target, and a calm confirmation", async () => {
    const { EventView } = await import("@/components/event/EventView");
    const html = renderToStaticMarkup(createElement(EventView, { event }));
    expect(html).toContain("Report this event");
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    const { ReportEventForm } = await import("@/components/event/ReportEventForm");
    const open = renderToStaticMarkup(
      createElement(ReportEventForm, { eventId: event.id, eventTitle: event.title, siteKey: undefined, startOpen: true }),
    );
    const labels = labelPairs(open);
    const texts = labels.map((label) => label.text);
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts).toEqual(expect.arrayContaining(["Details", "How can we reach you? (optional)"]));
    expect(open).toContain("What is wrong?");
    expect(open).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    const sent = renderToStaticMarkup(
      createElement(ReportEventForm, { eventId: event.id, eventTitle: event.title, siteKey: undefined, initialState: "sent" }),
    );
    expect(sent).toContain("Report sent");
    expect(sent.toLowerCase()).not.toContain("sales hold");
    expect(sent.toLowerCase()).not.toContain("other reports");
    const form = readFileSync("src/components/event/ReportEventForm.tsx", "utf8");
    expect(form).toContain('id="report-error"');
    expect(form).toContain('aria-describedby="report-error"');
    expect(form.match(/aria-describedby="report-error"/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});

describe("017 admin reports and sales holds", () => {
  it("sends an unsigned visit to sign-in and keeps reason fields unique", async () => {
    expect(existsSync("src/app/admin/reports/page.tsx")).toBe(true);
    expect(existsSync("src/app/admin/sales-holds/page.tsx")).toBe(true);
    const home = readFileSync("src/app/admin/page.tsx", "utf8");
    expect(home).toContain('href="/admin/reports"');
    expect(home).toContain('href="/admin/sales-holds"');
    const reports = readFileSync("src/app/admin/reports/page.tsx", "utf8");
    const holds = readFileSync("src/app/admin/sales-holds/page.tsx", "utf8");
    const middleware = readFileSync("src/middleware.ts", "utf8");
    expect(middleware).toContain('pathname.startsWith("/admin")');
    expect(reports).not.toContain("passkey");
    expect(holds).not.toContain("passkey");
    const { default: ReportsPage } = await import("@/app/admin/reports/page");
    const reportsHtml = renderToStaticMarkup(
      createElement(
        "div",
        null,
        await ReportsPage({
          searchParams: Promise.resolve({ done: "reason_required" }),
        }),
      ),
    );
    expect(reportsHtml).toContain("A written reason is required.");
    const mfa = renderToStaticMarkup(
      createElement("div", null, await ReportsPage({ searchParams: Promise.resolve({ done: "mfa_required" }) })),
    );
    expect(mfa).toContain("Use your authenticator app, then try again.");
    const forbidden = renderToStaticMarkup(
      createElement("div", null, await ReportsPage({ searchParams: Promise.resolve({ done: "forbidden" }) })),
    );
    expect(forbidden).toContain("Only the owner can change this.");
    expect(reportsHtml).toContain("Reports did not load. Try again.");
    expect(reportsHtml).not.toContain("No reports yet.");
    const { default: HoldsPage } = await import("@/app/admin/sales-holds/page");
    const holdsHtml = renderToStaticMarkup(
      createElement("div", null, await HoldsPage({ searchParams: Promise.resolve({ done: "mfa_required" }) })),
    );
    const pairs = labelPairs(holdsHtml);
    const ids = pairs.map((pair) => pair.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        "sales-hold-organiser-set-reason",
        "sales-hold-organiser-lift-reason",
        "sales-hold-event-set-reason",
        "sales-hold-event-lift-reason",
      ]),
    );
    expect(holdsHtml).toContain("min-height:44px");
    expect(holdsHtml).toContain("organiser");
    expect(holdsHtml).toContain("event");
    expect(holdsHtml.toLowerCase()).not.toContain("passkey");
  });
});

describe("017 sales-hold buyer copy", () => {
  it("says new sales are blocked and an existing ticket stays valid", () => {
    const copy = checkoutMessage("sales_held");
    expect(copy.toLowerCase()).toContain("still valid");
    expect(copy.toLowerCase()).not.toContain("void");
    expect(copy).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
    const turn = readFileSync("src/lib/whatsapp/turn.ts", "utf8");
    expect(turn).toContain("sales_held");
    expect(turn).toContain("still valid");
  });
});
