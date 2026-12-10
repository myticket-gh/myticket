import { mkdirSync } from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const REMOTE = "http://127.0.0.1:3101";

async function rememberConsent(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test.describe("event load error", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  test("an unknown slug stays a 404 when the lookup succeeds", async ({ page }) => {
    const response = await page.goto(`${REMOTE}/e/does-not-exist`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We cannot find that event");
    await expect(page.getByRole("heading", { name: "We couldn't load this event" })).toHaveCount(0);
    expect(await page.locator("html").getAttribute("id")).not.toBe("__next_error__");
  });

  test("a failed lookup shows the friendly screen instead of the global error", async ({ page }, testInfo) => {
    const response = await page.goto(`${REMOTE}/e/load-failed`);
    expect(response?.status()).toBe(503);
    expect(await page.locator("html").getAttribute("id")).not.toBe("__next_error__");
    const heading = page.getByRole("heading", { level: 1, name: "We couldn't load this event" });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(page.getByText("This is on our side. Please try again in a moment.")).toBeVisible();
    const again = page.getByRole("button", { name: "Try again" });
    const back = page.getByRole("link", { name: "Back to events" });
    await expect(again).toBeVisible();
    await expect(back).toHaveAttribute("href", "/");
    const robots = page.locator('meta[name="robots"]');
    expect(await robots.count()).toBeGreaterThan(0);
    for (const content of await robots.evaluateAll((els) => els.map((el) => el.getAttribute("content") ?? ""))) {
      expect(content).toMatch(/noindex/);
    }
    for (const target of await Promise.all([again.boundingBox(), back.boundingBox()])) {
      expect(target?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(target?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const family = await page.evaluate(async () => {
      await document.fonts.ready;
      const node = document.querySelector(".hm-status h1");
      return node ? getComputedStyle(node).fontFamily : "";
    });
    expect(family).toContain("Inter Home");
    expect(await heading.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");
    await page.keyboard.press("Tab");
    await expect(again).toBeFocused();
    expect(await again.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
    await expectAccessible(page);

    if (testInfo.project.name !== "chromium") return;
    const dir = "/opt/cursor/artifacts";
    mkdirSync(dir, { recursive: true });
    const shots: Array<[number, number, "light" | "dark", string]> = [
      [390, 844, "light", "event-load-error-390-light.png"],
      [390, 844, "dark", "event-load-error-390-dark.png"],
      [1024, 600, "light", "event-load-error-1024-light.png"],
      [1440, 900, "light", "event-load-error-1440-light.png"],
      [1440, 900, "dark", "event-load-error-1440-dark.png"],
    ];
    for (const [width, height, scheme, name] of shots) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height });
      await page.goto(`${REMOTE}/e/load-failed`);
      await expect(heading).toBeVisible();
      await page.screenshot({ path: path.join(dir, name), fullPage: true });
    }
  });
});
