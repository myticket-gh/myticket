import { describe, expect, it } from "vitest";

import { cedisToPesewas, normalizeGhanaPhone } from "@/lib/checkout/phone";

describe("ghana phone", () => {
  it("normalises local and international forms", () => {
    expect(normalizeGhanaPhone("024 123 4567")).toBe("+233241234567");
    expect(normalizeGhanaPhone("+233241234567")).toBe("+233241234567");
    expect(normalizeGhanaPhone("233241234567")).toBe("+233241234567");
  });

  it("rejects short numbers", () => {
    expect(normalizeGhanaPhone("024123")).toBeNull();
  });
});

describe("cedis to pesewas", () => {
  it("avoids floating point", () => {
    expect(cedisToPesewas("100")).toBe(10000);
    expect(cedisToPesewas("250.50")).toBe(25050);
    expect(cedisToPesewas("1,250.5")).toBe(125050);
    expect(cedisToPesewas("10.999")).toBeNull();
  });
});
