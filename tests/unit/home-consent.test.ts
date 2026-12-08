import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("consent restyle stays off the old button classes", () => {
  it("does not use the Ember primary button, and the shared primary button is unchanged", () => {
    const banner = readFileSync("src/components/consent/ConsentBanner.tsx", "utf8");
    const buttons = readFileSync("src/styles/components.css", "utf8");
    expect(banner).not.toContain("btn-primary");
    expect(banner).not.toContain("btn-quiet");
    expect(banner).toContain('aria-label="Privacy choices"');
    expect(banner).toContain('setConsent("declined")');
    expect(banner).toContain('setConsent("granted")');
    expect(buttons).toContain(".btn-primary {");
    expect(buttons).toContain("background: var(--btn-bg);");
  });
});
