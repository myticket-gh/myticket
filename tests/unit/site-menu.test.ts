import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteMenu } from "@/components/shell/SiteMenu";

describe("phone menu", () => {
  it("keeps Sign in for signed-out guests who already have a ticket session", () => {
    const html = renderToStaticMarkup(
      createElement(SiteMenu, {
        signedIn: false,
        showTicket: true,
        ticketHref: "/tickets",
        onClose: () => undefined,
      }),
    );
    expect(html).toContain("Sign in");
    expect(html).toContain('href="/auth/sign-in"');
    expect(html).toContain("Sell tickets");
    expect(html).toContain('href="/organizer"');
    expect(html).toContain("Your tickets");
  });
});
