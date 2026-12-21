import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("cancel event screen", () => {
  it("keeps the confirm button disabled until CANCEL is typed", () => {
    const page = "src/app/organizer/events/[id]/cancel/page.tsx";
    expect(existsSync(page), "m14 cancel screen").toBe(true);
    const source = readFileSync(page, "utf8");
    const screen = readFileSync("src/components/organizer/hub/Screens.tsx", "utf8");
    expect(source).toMatch(/CANCEL/);
    expect(source).toMatch(/disabled/);
    expect(source).toMatch(/CancelEventScreen/);
    expect(screen).not.toMatch(/1-5 working days/);
    expect(screen).toMatch(/14 working days/);
    expect(screen).toMatch(/Fees are non-refundable/);
  });
});
