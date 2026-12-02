import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function channel(hex: string): number {
  const value = Number.parseInt(hex, 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function contrast(foreground: string, background: string): number {
  const lum = (hex: string) => {
    const normalized = hex.replace("#", "");
    const red = channel(normalized.slice(0, 2));
    const green = channel(normalized.slice(2, 4));
    const blue = channel(normalized.slice(4, 6));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const lighter = Math.max(lum(foreground), lum(background));
  const darker = Math.min(lum(foreground), lum(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function rule(css: string, selector: string): { color: string; background: string } {
  const block = css.split("}").find((part) => part.includes(selector));
  const color = block?.match(/color:\s*(#[0-9a-fA-F]{6})/)?.[1] ?? "";
  const background = block?.match(/background:\s*(#[0-9a-fA-F]{6})/)?.[1] ?? "";
  return { color, background };
}

describe("scanner verdict contrast", () => {
  it("keeps green, amber, and red verdict text at 4.5:1 or better", () => {
    const css = readFileSync(path.join(process.cwd(), "src/styles/scanner.css"), "utf8");
    for (const selector of [".gate-valid", ".gate-already", ".gate-invalid"]) {
      const colors = rule(css, selector);
      expect(contrast(colors.color, colors.background), selector).toBeGreaterThanOrEqual(4.5);
    }
  });
});
