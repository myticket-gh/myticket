import fs from "node:fs";

import { describe, expect, it } from "vitest";

const css = fs.readFileSync("src/styles/organiser-setup.css", "utf8");

function block(selector: string): string {
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)];
  const found = rules.find((rule) => {
    const selectors = rule[1]
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    return selectors.length === 1 && selectors[0] === selector;
  });
  return found ? `${found[1]}{${found[2]}}` : "";
}

describe("organiser setup compact inline rows", () => {
  it("keeps 16px type on inline setup inputs so iPhone Safari does not zoom", () => {
    expect(block(".os-inline")).toContain("font-size: 16px");
    expect(block(".os-inline.os-sub")).toContain("font-size: 16px");
  });

  it("keeps the primary setup button at 44px", () => {
    expect(block(".os-btn")).toContain("min-height: 44px");
  });

  it("keeps stacked lineup and date fields compact so Save stays in the phone frame", () => {
    expect(block(".os-inline")).not.toContain("min-height: 44px");
    expect(block(".os-inline.os-sub")).not.toContain("min-height: 44px");
    expect(block(".os-artist")).toMatch(/min-height:\s*(5[6-9]|[6-9]\d)px/);
    expect(block(".os-pass")).toMatch(/min-height:\s*(5[6-9]|[6-9]\d)px/);
  });
});
