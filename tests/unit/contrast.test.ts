import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function channel(hex: string, index: number): number {
  const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function contrast(foreground: string, background: string): number {
  const lum = (hex: string) =>
    0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
  const lighter = Math.max(lum(foreground), lum(background));
  const darker = Math.min(lum(foreground), lum(background));
  return (lighter + 0.05) / (darker + 0.05);
}

/** Luma D1 pairs. Body text needs 4.5; UI chrome and large bold type need 3. */
const bodyPairs: Array<[string, string, string]> = [
  ["text on page", "#151515", "#F8F8F8"],
  ["dark text on dark page", "#FFFFFF", "#151515"],
  ["muted on page", "#6E6E6E", "#F8F8F8"],
  ["dark muted on page", "#959595", "#151515"],
  ["placeholder on card", "#757575", "#FFFFFF"],
  ["dark placeholder on card", "#959595", "#232323"],
  ["danger on page", "#BA231D", "#F8F8F8"],
  ["danger on tint", "#BA231D", "#FFE2DD"],
  ["dark danger on page", "#FF867C", "#151515"],
  ["dark danger on tint", "#FF867C", "#3B1716"],
  ["button label", "#FFFFFF", "#353535"],
  ["button label pressed", "#FFFFFF", "#151515"],
  ["dark button label", "#151515", "#FFFFFF"],
  ["text-2 on page", "#555555", "#F8F8F8"],
  ["dark text-2 on page", "#D4D4D4", "#151515"],
  ["success on page", "#10742F", "#F8F8F8"],
  ["dark success on page", "#7EE296", "#151515"],
  ["brand ink on page", "#D01A5F", "#F8F8F8"],
  ["dark brand ink on page", "#FC8DB4", "#151515"],
  ["warning on page", "#826019", "#F8F8F8"],
  ["dark warning on page", "#F6CF74", "#151515"],
];

const uiPairs: Array<[string, string, string]> = [
  ["field border on card", "#8A8A8A", "#FFFFFF"],
  ["dark field border on card", "#757575", "#232323"],
  ["button fill on page", "#353535", "#F8F8F8"],
  ["button fill on dark page", "#FFFFFF", "#151515"],
  ["focus on page", "#151515", "#F8F8F8"],
  ["dark focus on page", "#FFFFFF", "#151515"],
];

const homeBody: Array<[string, string, string]> = [
  ["home text on page", "#151515", "#F8F8F8"],
  ["home text on card", "#151515", "#FFFFFF"],
  ["home text on soft", "#151515", "#ECECEC"],
  ["home white on dark page", "#FFFFFF", "#151515"],
  ["home white on dark card", "#FFFFFF", "#232323"],
  ["home muted on card", "#6E6E6E", "#FFFFFF"],
  ["home muted on page", "#6E6E6E", "#F8F8F8"],
  ["home text-2 on soft", "#555555", "#ECECEC"],
  ["home dark muted on page", "#959595", "#151515"],
  ["home dark muted on card", "#959595", "#232323"],
  ["home button label", "#FFFFFF", "#353535"],
  ["home dark button label", "#151515", "#FFFFFF"],
  ["home danger on page", "#BA231D", "#F8F8F8"],
  ["home danger on card", "#BA231D", "#FFFFFF"],
  ["home dark danger on page", "#FF867C", "#151515"],
  ["home dark danger on card", "#FF867C", "#232323"],
];

const homeUi: Array<[string, string, string]> = [
  ["home focus on page", "#151515", "#F8F8F8"],
  ["home focus on card", "#151515", "#FFFFFF"],
  ["home dark focus on page", "#FFFFFF", "#151515"],
  ["home dark focus on card", "#FFFFFF", "#232323"],
  ["home field on page", "#8A8A8A", "#F8F8F8"],
  ["home field on card", "#8A8A8A", "#FFFFFF"],
  ["home dark field on page", "#757575", "#151515"],
  ["home dark field on card", "#757575", "#232323"],
];

describe("shared component contrast", () => {
  it("keeps homepage text pairs at 4.5:1", () => {
    for (const [name, fg, bg] of homeBody) {
      expect(contrast(fg, bg), `${name} ${contrast(fg, bg).toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps homepage focus rings and field borders at 3:1", () => {
    for (const [name, fg, bg] of homeUi) {
      expect(contrast(fg, bg), `${name} ${contrast(fg, bg).toFixed(2)}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("theme contrast WCAG 2.2 AA", () => {
  it("keeps body text at 4.5:1 in light and dark", () => {
    for (const [name, fg, bg] of bodyPairs) {
      expect(contrast(fg, bg), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps UI parts at 3:1 in light and dark", () => {
    for (const [name, fg, bg] of uiPairs) {
      expect(contrast(fg, bg), name).toBeGreaterThanOrEqual(3);
    }
  });

  it("does not let the primary button use the Ember fill that fails AA", () => {
    const css = readFileSync(path.join(process.cwd(), "src/styles/components.css"), "utf8");
    expect(css).toContain("background: var(--btn-bg)");
    expect(css).not.toMatch(/\.btn-primary\s*\{[^}]*background:\s*var\(--ember\)/);
    const tokens = readFileSync(path.join(process.cwd(), "src/styles/tokens.css"), "utf8");
    expect(tokens).toContain("--action: #353535");
    expect(tokens).toContain("--btn-bg: var(--action)");
    expect(tokens).toContain("--btn-fg: var(--action-fg)");
    expect(tokens).not.toContain("--btn-bg: #b93a19");
  });

  it("keeps the share card on Paper with Ink text, not Ember under the words", () => {
    const card = readFileSync(path.join(process.cwd(), "src/app/e/[slug]/opengraph-image.tsx"), "utf8");
    expect(card).toContain('const PAPER = "#F7F2EA"');
    expect(card).toContain('const INK = "#16120E"');
    expect(card).toContain("background: PAPER");
    expect(card).toContain("color: INK");
    expect(card).toContain('const EMBER_DEEP = "#B93A19"');
    expect(card).toContain("background: EMBER_DEEP");
    expect(card).not.toContain("EXAMPLE");
    expect(card).not.toMatch(/color:\s*"#(D9441E|F0643E|FF8A63)"/i);
  });
});
