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
      ["/saved", "/account/saved"],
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
    expect(manage).toContain("event.status === \"draft\" ? `/organizer/events/${event.id}/edit` : undefined");
  });

  it("removes gate debug text", () => {
    const gate = readFileSync("src/app/organizer/events/[id]/gate/page.tsx", "utf8");
    expect(gate).not.toContain("Checked in:");
    expect(gate).not.toContain("A".repeat(60));
  });

  it("labels refund statuses from stored refund rows", () => {
    expect(refundStatusLabel("succeeded", null)).toBe("Refunded");
    expect(refundStatusLabel("sent", "processed")).toBe("Refunded");
    expect(refundStatusLabel("recorded", "processed")).toBe("Refunded");
    expect(refundStatusLabel("sent", null)).toBe("In progress");
    expect(refundStatusLabel("sent", "pending")).toBe("In progress");
    expect(refundStatusLabel("recorded", null)).toBe("In progress");
    for (const status of ["failed", "needs_attention", "needs-attention"]) {
      expect(refundStatusLabel(status, null)).toBe("Needs buyer");
      expect(refundStatusLabel("sent", status)).toBe("Needs buyer");
    }
  });

  it("submits password sign-in once and guards repeated submissions", () => {
    const screens = readFileSync("src/components/auth/front-door/screens.tsx", "utf8");
    const more = screens.slice(screens.indexOf("export function MoreOptionsScreen"));
    const start = more.lastIndexOf("<button", more.indexOf("af-more-submit"));
    const submit = more.slice(start, more.indexOf("</button>", start));
    expect(submit).toContain('type={preview ? "button" : "submit"}');
    expect(submit).toContain("onClick={preview ? onSubmit : undefined}");

    const live = readFileSync("src/components/auth/front-door/live.tsx", "utf8");
    const component = live.slice(live.indexOf("export function MoreOptionsLive"));
    const handler = component.slice(component.indexOf("async function onSubmit"), component.indexOf("<MoreOptionsScreen"));
    expect(handler).toContain("if (busy) return;");
  });

  it("scopes door-code styling to the door-code screen", () => {
    const css = readFileSync("src/styles/scanner.css", "utf8");
    const added = css.slice(css.indexOf("/* Wave 3:")).replace(/\/\*[\s\S]*?\*\//g, "");
    const door = readFileSync("src/components/scanner/LiveDoor.tsx", "utf8");
    expect(door).toContain('className="gate-code-form"');
    expect(door).toContain("gate-door-code");
    expect(added).toContain(".gate-code-form button");
    for (const block of added.split("}")) {
      if (!block.includes("{")) continue;
      expect(block.split("{")[0].trim()).toMatch(/gate-door-code|gate-code-form/);
    }
  });
});
