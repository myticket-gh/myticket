import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { EXAMPLE_PASS_HOLDERS, EXAMPLE_PASS_TITLE } from "@/lib/tickets/examples";
import { footerHref, hrefPath, prefetchTarget } from "@/lib/nav/public-links";
import { SUPPORT_CONTACT } from "@/lib/whatsapp/templates";

describe("public footer links", () => {
  it("points About, free events, and delete-my-data at real pages", () => {
    expect(footerHref.about).toBe("/help");
    expect(footerHref.free).toBe("/events?price=free");
    expect(footerHref.deleteData).toBe("/account/delete");
    expect(footerHref.featured).toBe("/featured");
    for (const href of Object.values(footerHref)) {
      expect(prefetchTarget(href), href).toBe(true);
      expect(["/about", "/free", "/delete-my-data"]).not.toContain(hrefPath(href));
    }
  });
});

describe("placeholder support copy", () => {
  it("does not publish the fake WhatsApp number", () => {
    const screens = readFileSync("src/components/public-info/screens.tsx", "utf8");
    const templates = readFileSync("src/lib/whatsapp/templates.ts", "utf8");
    expect(screens).not.toContain("000 0000");
    expect(screens).not.toContain("233300000000");
    expect(screens).not.toContain("PLACEHOLDER");
    expect(templates).not.toContain("000 0000");
    expect(SUPPORT_CONTACT).toBe("help@myticket.gh");
  });
});

describe("example ticket copy", () => {
  it("uses realistic Ghanaian holder names on the public example pass", () => {
    expect(EXAMPLE_PASS_TITLE).toBe("Highlife Night");
    expect(EXAMPLE_PASS_HOLDERS.length).toBeGreaterThan(0);
    for (const name of EXAMPLE_PASS_HOLDERS) {
      expect(name).not.toMatch(/A{10,}|B{10,}/);
      expect(name.length).toBeLessThan(40);
    }
    expect(EXAMPLE_PASS_HOLDERS).toContain("Ama Mensah");
    const source = readFileSync("src/components/ticket/TicketPass.tsx", "utf8");
    expect(source).toContain("EXAMPLE_PASS_HOLDERS");
    expect(source).not.toContain("WORST_TICKET_NAMES");
    expect(source).not.toContain("Long Name Night");
  });
});
