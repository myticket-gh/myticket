import { afterEach, describe, expect, it, vi } from "vitest";

import { cityFromUrl, cityLinkTarget, prefetchTarget } from "@/lib/nav/public-links";
import { applyAppearance } from "@/lib/ui/appearance";
import { formatCountdown, holdWarns } from "@/lib/ui/countdown";
import { moneyLabel } from "@/lib/ui/money";
import { QUANTITY_MAX, QUANTITY_MIN, stepQuantity } from "@/lib/ui/quantity";

describe("quantity stepper", () => {
  it("stays inside 1 to 10", () => {
    expect(QUANTITY_MIN).toBe(1);
    expect(QUANTITY_MAX).toBe(10);
    expect(stepQuantity(1, -1)).toBe(1);
    expect(stepQuantity(10, 1)).toBe(10);
    expect(stepQuantity(3, 1)).toBe(4);
    expect(stepQuantity(3, -1)).toBe(2);
  });

  it("treats a broken value as the minimum before stepping", () => {
    expect(stepQuantity(Number.NaN, 0)).toBe(1);
    expect(stepQuantity(4.8, 1)).toBe(5);
  });
});

describe("money text", () => {
  it("reuses the cedis formatter with a non-breaking space", () => {
    const price = moneyLabel(25000);
    expect(price).toBe("GH¢\u00a0250.00");
    expect(price).toContain("\u00a0");
    expect(price).not.toContain("GH¢ ");
  });

  it("keeps a free ticket as Free", () => {
    expect(moneyLabel(0)).toBe("Free");
    expect(moneyLabel(0, true)).toBe("Free");
  });
});

describe("countdown", () => {
  it("formats minutes and seconds without wrapping hours", () => {
    expect(formatCountdown(7 * 60_000 + 42_000)).toBe("7:42");
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(90 * 60_000)).toBe("90:00");
    expect(formatCountdown(-20)).toBe("0:00");
  });

  it("warns only while time remains under two minutes", () => {
    expect(holdWarns(119_999)).toBe(true);
    expect(holdWarns(120_000)).toBe(true);
    expect(holdWarns(120_001)).toBe(false);
    expect(holdWarns(0)).toBe(false);
  });
});

describe("appearance", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sets data-theme even when storage throws", () => {
    const attributes = new Map<string, string>();
    vi.stubGlobal("document", {
      documentElement: {
        setAttribute(name: string, value: string) {
          attributes.set(name, value);
        },
        removeAttribute(name: string) {
          attributes.delete(name);
        },
      },
    });
    vi.stubGlobal("localStorage", {
      setItem() {
        throw new Error("blocked");
      },
    });

    applyAppearance("dark");
    expect(attributes.get("data-theme")).toBe("dark");
    applyAppearance("light");
    expect(attributes.get("data-theme")).toBe("light");
    applyAppearance("system");
    expect(attributes.has("data-theme")).toBe(false);
  });
});

describe("step 021 leftovers", () => {
  it("carries a clicked city only when the URL already names one", () => {
    expect(cityFromUrl("?city=kumasi")).toBe("Kumasi");
    expect(cityFromUrl("")).toBeNull();
    expect(cityLinkTarget("Tema", "Kumasi")).toBe("/?city=Tema");
    expect(cityLinkTarget("Accra", null)).toBe("/");
  });

  it("does not prefetch pages that are not built", () => {
    expect(prefetchTarget("/about")).toBe(true);
    expect(prefetchTarget("/help")).toBe(true);
    expect(prefetchTarget("/events?price=free")).toBe(true);
    expect(prefetchTarget("/account/delete")).toBe(true);
    expect(prefetchTarget("/#sell")).toBe(true);
    expect(prefetchTarget("/")).toBe(true);
    expect(prefetchTarget("/find")).toBe(true);
  });
});
