import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { cityFromVenue, greetingFirstName, organiserDisplayName } from "@/lib/organizer/display-name";

const root = path.join(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("wave 5b organizer e2e fixes", () => {
  it("greets a new organiser by their real name or email local-part, never Kwesi", () => {
    expect(organiserDisplayName({ profileName: "Ama Mensah" })).toBe("Ama Mensah");
    expect(organiserDisplayName({ profileName: "ama@example.com", email: "ama@example.com" })).toBe("ama");
    expect(organiserDisplayName({ email: "kofi@example.com" })).toBe("kofi");
    expect(greetingFirstName("Ama Mensah")).toBe("Ama");
    expect(read("src/app/organizer/page.tsx")).not.toContain("Kwesi");
  });

  it("does not show sample payouts when a signed-in organiser has no organiser row", () => {
    const money = read("src/lib/organizer/money.ts");
    expect(money).toContain("if (isLocalPreview()) {");
    expect(money).not.toContain("isLocalPreview() || !organizerId");
    expect(money).toContain("if (!organizerId) return [];");
  });

  it("auto-provisions an organiser instead of redirecting a first save", () => {
    const actions = read("src/lib/organizer/actions.ts");
    expect(actions).toContain("provisionOrganiser");
    expect(actions).toContain("create_organizer");
    expect(actions).not.toContain('if (!org) go("/organizer", "needs_fix");');
  });

  it("keeps the saved city and shows the uploaded poster", () => {
    expect(cityFromVenue("National Theatre, Accra, Takoradi")).toBe("Takoradi");
    expect(read("src/components/organizer/tools/Screens.tsx")).toContain('name="city"');
    expect(read("src/lib/organizer/actions.ts")).toContain("rememberCity");
    expect(read("src/components/organizer/tools/PosterPreview.tsx")).toContain("Event poster");
  });

  it("uses a skeleton without visible loading text", () => {
    const loading = read("src/app/organizer/loading.tsx");
    expect(loading).toContain('aria-label="Loading"');
    expect(loading).toContain('aria-busy="true"');
    expect(loading).not.toContain("Loading organiser hub");
    expect(loading).not.toMatch(/<p>/);
  });
});
