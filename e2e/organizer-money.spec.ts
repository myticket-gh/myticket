import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const artifactDir = "/opt/cursor/artifacts";

async function expectAccessible(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test.describe("organiser money screens (local preview)", () => {
  test("me2 payouts and s10 dashboard in light and dark", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const viewport of [
        { width: 390, height: 844, tag: "phone" },
        { width: 1280, height: 900, tag: "desktop" },
      ]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto("/organizer/payouts");
        await expect(page.getByRole("heading", { level: 1, name: "Payouts" })).toBeVisible();
        await expect(page.getByRole("group", { name: "Payout totals" })).toBeVisible();
        await expectAccessible(page);
        await page.screenshot({
          path: `${artifactDir}/me2-${viewport.tag}-${scheme}.png`,
          fullPage: true,
        });
      }
    }

    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/organizer/events");
    const firstEvent = page.getByRole("link").first();
    await firstEvent.click();
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Held for you" })).toBeVisible();
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const viewport of [
        { width: 390, height: 844, tag: "phone" },
        { width: 1280, height: 900, tag: "desktop" },
      ]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.reload();
        await expectAccessible(page);
        await page.screenshot({
          path: `${artifactDir}/s10-${viewport.tag}-${scheme}.png`,
          fullPage: true,
        });
      }
    }
  });
});