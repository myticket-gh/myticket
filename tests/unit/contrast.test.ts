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

/** Pairs used on Slice 1 screens. Body text needs 4.5; UI chrome and large bold type need 3. */
const bodyPairs: Array<[string, string, string]> = [
  ["ink on paper", "#16120E", "#F7F2EA"],
  ["dark ink on dark paper", "#F3EDE3", "#14110E"],
  ["muted on paper", "#6E6457", "#F7F2EA"],
  ["dark muted on paper", "#B3A898", "#14110E"],
  ["placeholder on paper", "#786d5f", "#F7F2EA"],
  ["placeholder on surface", "#786d5f", "#ffffff"],
  ["dark placeholder on paper", "#9a8f80", "#14110E"],
  ["dark placeholder on surface", "#9a8f80", "#1c1814"],
  ["danger on paper", "#9c1c14", "#F7F2EA"],
  ["danger on note", "#9c1c14", "#fbe3e1"],
  ["dark danger on paper", "#ff8a80", "#14110E"],
  ["dark danger on note", "#ff8a80", "#3a1612"],
  ["button label", "#ffffff", "#b93a19"],
  ["button label pressed", "#ffffff", "#8f2a10"],
  ["disabled text on sand", "#3d352d", "#EDE5D6"],
  ["dark disabled text on sand", "#d8cfc2", "#221D18"],
  ["gold badge label", "#16120e", "#F0B323"],
  ["gold ink on gold tint", "#6b4a00", "#FBEBC4"],
  ["dark gold ink on tint", "#f0b323", "#3A2E10"],
  ["forest on paper", "#0E5A3A", "#F7F2EA"],
  ["dark forest on paper", "#3FB27F", "#14110E"],
  ["link ember deep on paper", "#B93A19", "#F7F2EA"],
  ["dark link on paper", "#FF8A63", "#14110E"],
  ["ink-2 on paper", "#3d352d", "#F7F2EA"],
  ["dark ink-2 on paper", "#d8cfc2", "#14110E"],
];

const uiPairs: Array<[string, string, string]> = [
  ["field border on paper", "#8c8170", "#F7F2EA"],
  ["dark field border on paper", "#7a6e60", "#14110E"],
  ["button fill on paper", "#b93a19", "#F7F2EA"],
  ["button fill on dark paper", "#b93a19", "#14110E"],
  ["focus ink on paper", "#16120E", "#F7F2EA"],
  ["dark focus on paper", "#F3EDE3", "#14110E"],
];

/** Homepage palette used by the shared components. Body text needs 4.5; focus rings and borders need 3. */
const homeBody: Array<[string, string, string]> = [
  ["home ink on page", "#111111", "#F7F7F7"],
  ["home ink on card", "#111111", "#FFFFFF"],
  ["home ink on soft", "#111111", "#EFEFEF"],
  ["home white on page", "#FFFFFF", "#111111"],
  ["home white on card", "#FFFFFF", "#1D1D1D"],
  ["home white on menu", "#FFFFFF", "#292929"],
  ["home muted on card", "#5C5C5C", "#FFFFFF"],
  ["home muted on page", "#5C5C5C", "#F7F7F7"],
  ["home muted on soft", "#5C5C5C", "#EFEFEF"],
  ["home dark muted on page", "#A8A8A8", "#111111"],
  ["home dark muted on card", "#A8A8A8", "#1D1D1D"],
  ["home dark muted on menu", "#A8A8A8", "#292929"],
  ["home button label", "#FFFFFF", "#111111"],
  ["home dark button label", "#111111", "#FFFFFF"],
  ["home danger on page", "#9c1c14", "#F7F7F7"],
  ["home danger on card", "#9c1c14", "#FFFFFF"],
  ["home dark danger on page", "#ff8a80", "#111111"],
  ["home dark danger on card", "#ff8a80", "#1D1D1D"],
  ["home dark danger on menu", "#ff8a80", "#292929"],
];

const homeUi: Array<[string, string, string]> = [
  ["home focus on page", "#111111", "#F7F7F7"],
  ["home focus on card", "#111111", "#FFFFFF"],
  ["home dark focus on page", "#FFFFFF", "#111111"],
  ["home dark focus on card", "#FFFFFF", "#1D1D1D"],
  ["home field on page", "#858585", "#F7F7F7"],
  ["home field on card", "#858585", "#FFFFFF"],
  ["home dark field on page", "#7A7A7A", "#111111"],
  ["home dark field on card", "#7A7A7A", "#1D1D1D"],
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
    expect(tokens).toContain("--btn-bg: #b93a19");
    expect(tokens).toContain("--on-gold: #16120e");
    expect(tokens).toContain("--btn-fg: #ffffff");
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
