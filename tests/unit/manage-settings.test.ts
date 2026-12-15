import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { freeRunningOut, normalizeCode, suggestEventCode } from "@/lib/organizer/manage-data";
import { posterPdf } from "@/lib/organizer/share-poster";

describe("organiser manage settings", () => {
  it("suggests an event code from the first useful word and the day", () => {
    expect(suggestEventCode("Accra Sunset Sessions", "2026-12-19T16:00:00.000Z")).toBe("sunset19");
    expect(normalizeCode("SUNSET 19!")).toBe("sunset19");
  });

  it("marks free tickets as running out only with 1 to 10 left", () => {
    expect(freeRunningOut(92, 100)).toBe(true);
    expect(freeRunningOut(90, 100)).toBe(true);
    expect(freeRunningOut(89, 100)).toBe(false);
    expect(freeRunningOut(100, 100)).toBe(false);
    expect(freeRunningOut(0, 100)).toBe(false);
  });

  it("builds a poster PDF that is not a ticket file", () => {
    const pdf = posterPdf({ title: "Accra Sunset Sessions", when: "Sat 19 Dec", url: "https://myticket.gh/s/sunset19" });
    const text = new TextDecoder().decode(pdf);
    expect(text.startsWith("%PDF")).toBe(true);
    expect(text).toContain("This QR is not a ticket.");
  });

  it("does not save a payout account from the change screen", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "src/app/organizer/payouts/change/page.tsx"), "utf8");
    const screen = fs.readFileSync(path.join(process.cwd(), "src/components/organizer/manage/Screens.tsx"), "utf8");
    expect(source).not.toMatch(/save_test_recipient|createTestRecipient|action" value="recipient"/);
    expect(screen).not.toMatch(/save_test_recipient|createTestRecipient/);
    expect(screen).toContain("Nothing was sent, and no money moves.");
  });
});
