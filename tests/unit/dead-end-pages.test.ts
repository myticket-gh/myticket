import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ConfirmView } from "@/components/checkout/ConfirmView";
import { SearchLanding } from "@/components/discover/SearchLanding";
import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { OrganizerLanding } from "@/components/organizer/OrganizerLanding";

describe("dead-end pages", () => {
  it("renders a focused search landing instead of the homepage hero", () => {
    const html = renderToStaticMarkup(createElement(SearchLanding, { city: "Accra" }));
    expect(html).toContain("Search events");
    expect(html).toContain('action="/search"');
    expect(html).toContain("Accra");
    expect(html).toContain("This weekend");
    expect(html).not.toContain("What’s on in");
    expect(html).not.toContain("This weekend in");
  });

  it("wraps the signed-out organizer gate with back and returnTo sign-in", () => {
    const html = renderToStaticMarkup(createElement(OrganizerGate, { returnTo: "/organizer" }));
    expect(html).toContain("Your events");
    expect(html).toContain('href="/"');
    expect(html).toContain("/auth/sign-in?returnTo=%2Forganizer");
    expect(html).not.toContain("running locally");
    expect(html).not.toContain("?next=");
  });

  it("renders the signed-in organizer landing as monochrome tiles", () => {
    const html = renderToStaticMarkup(
      createElement(OrganizerLanding, {
        name: "Outer Space (sample)",
        payoutReady: false,
      }),
    );
    expect(html).toContain("Your events");
    expect(html).toContain("Host name: Outer Space (sample)");
    expect(html).toContain('href="/organizer/events"');
    expect(html).toContain('href="/organizer/events/new"');
    expect(html).toContain('href="/organizer/get-paid"');
    expect(html).toContain('href="/organizer/payouts"');
    expect(html).toContain('href="/organizer/featured"');
    expect(html).toContain("Browse events");
    expect(html).toContain("hm-org-tile");
    expect(html).not.toContain("running locally");
  });

  it("gives confirmation an exit and explore CTA", () => {
    const html = renderToStaticMarkup(
      createElement(ConfirmView, {
        model: {
          kind: "free",
          title: "Street Art Walk",
          ticketHref: "/c/example/ticket",
        },
      }),
    );
    expect(html).toContain("Explore more events");
    expect(html).toContain('href="/events"');
    expect(html).toMatch(/aria-label="(Close|Back)"/);
  });
});
