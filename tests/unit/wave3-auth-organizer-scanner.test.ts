import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { refundStatusLabel } from "@/lib/organizer/refunds";

describe("wave 3 auth, organizer and scanner", () => {
  it("renders live sign-in as a standalone page, not a sheet over Discover", () => {
    const live = readFileSync("src/components/auth/front-door/live.tsx", "utf8");
    const screens = readFileSync("src/components/auth/front-door/screens.tsx", "utf8");
    expect(live).toContain("<SignInSheet\n        standalone");
    expect(screens).toContain("if (standalone)");
  });

  it("makes the more-options sign-in button a full-width submit", () => {
    const screens = readFileSync("src/components/auth/front-door/screens.tsx", "utf8");
    expect(screens).toContain('type={preview ? "button" : "submit"}');
    expect(screens).toContain("af-more-submit");
  });

  it("redirects common dead-end URLs", () => {
    const config = readFileSync("next.config.ts", "utf8");
    for (const [from, to] of [
      ["/auth/sign-up", "/auth/sign-in"],
      ["/account", "/account/settings"],
      ["/profile", "/account/settings"],
      ["/my-tickets", "/tickets"],
      ["/scanner", "/gate-scanner"],
      ["/sell", "/organizer"],
    ]) {
      expect(config).toContain(`source: "${from}", destination: "${to}"`);
    }
  });

  it("opens saved drafts in the editor instead of a blank new event", () => {
    const list = readFileSync("src/app/organizer/events/page.tsx", "utf8");
    const manage = readFileSync("src/app/organizer/events/[id]/page.tsx", "utf8");
    expect(list).not.toContain('editHref: draft ? "/organizer/events/new"');
    expect(list).toContain("/edit");
    expect(manage).toContain("editHref: `/organizer/events/${event.id}/edit`");
  });

  it("removes gate debug text", () => {
    const gate = readFileSync("src/app/organizer/events/[id]/gate/page.tsx", "utf8");
    expect(gate).not.toContain("Checked in:");
    expect(gate).not.toContain("A".repeat(60));
  });

  it("labels refund statuses from stored refund rows", () => {
    expect(refundStatusLabel("sent", null)).toBe("Refunded");
    expect(refundStatusLabel("recorded", null)).toBe("In progress");
    expect(refundStatusLabel("failed", null)).toBe("Needs buyer");
  });
});
