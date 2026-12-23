import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HomeScreen } from "@/components/home/HomeScreen";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { buildHome } from "@/lib/events/home";

const noop = () => undefined;

function header(signedIn: boolean, pathname = "/") {
  return renderToStaticMarkup(
    createElement(SiteHeader, {
      signedIn,
      query: "",
      menuOpen: false,
      pathname,
      onQuery: noop,
      onOpenMenu: noop,
      onOpenSearch: noop,
    }),
  );
}

describe("unified site header", () => {
  it("sends signed-out Sell tickets to /organizer and hides Your ticket text", () => {
    const html = header(false);
    expect(html).toContain('href="/organizer"');
    expect(html).toContain("Sell tickets");
    expect(html).toContain("Sign in");
    expect(html).toContain('href="/auth/sign-in"');
    expect(html).not.toContain("Your ticket");
    expect(html).not.toContain('href="/#sell"');
  });

  it("hides Sign in on the sign-in routes", () => {
    const html = header(false, "/auth/sign-in");
    expect(html).not.toContain(">Sign in<");
    expect(header(false, "/auth/sign-in/whatsapp")).not.toContain(">Sign in<");
  });

  it("shows a ticket icon and account control when signed in", () => {
    const html = header(true);
    expect(html).toContain('aria-label="Your tickets"');
    expect(html).toContain('href="/tickets"');
    expect(html).toContain('aria-label="Account"');
    expect(html).not.toContain(">Sign in<");
    expect(html).not.toContain(">Your ticket<");
  });

  it("uses the same signed-out header on the homepage shell", () => {
    const html = renderToStaticMarkup(createElement(HomeScreen, { home: buildHome(new Date("2026-12-09T12:00:00.000Z")), signedIn: false }));
    expect(html).toContain('class="hm-btn hm-nav-sell" href="/organizer"');
    expect(html).not.toContain("Your ticket");
  });
});
