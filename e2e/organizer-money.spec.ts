import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { MONEY_SUMMARY_TEST_ERROR_HEADER } from "../src/lib/organizer/money";

const artifactDir = "/opt/cursor/artifacts";

async function expectAccessible(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test.describe("organiser money screens (local preview)", () => {
  test.setTimeout(120_000);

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
    await page.goto("/organizer/events/e-highlife/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: /Highlife/i })).toBeVisible();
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

  test("money load errors are distinct from empty totals", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
    await page.setExtraHTTPHeaders({ [MONEY_SUMMARY_TEST_ERROR_HEADER]: "1" });
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/organizer/payouts");
    await expect(page.locator("main [role='alert']")).toContainText("could not load your payout totals");
    await expect(page.getByRole("group", { name: "Payout totals" })).toHaveCount(0);
    await page.screenshot({ path: `${artifactDir}/me2-error-phone-light.png`, fullPage: true });

    await page.emulateMedia({ colorScheme: "dark" });
    await page.screenshot({ path: `${artifactDir}/me2-error-phone-dark.png`, fullPage: true });

    await page.goto("/organizer/events/e-highlife/dashboard");
    await expect(page.locator("main [role='alert']")).toContainText("could not load money for this event");
    await page.screenshot({ path: `${artifactDir}/s10-error-phone-dark.png`, fullPage: true });
  });

  test("held card does not overflow horizontally at 320px", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto("/organizer/events/e-highlife/dashboard");
      await expect(page.getByRole("heading", { name: "Held for you" })).toBeVisible();
      const overflow = await page.evaluate(() => {
        const head = document.querySelector(".money-held-head");
        const badge = head?.querySelector(".badge");
        const view = document.documentElement.clientWidth;
        const badgeRight = badge?.getBoundingClientRect().right ?? 0;
        return {
          document: document.documentElement.scrollWidth - view,
          badgePastHead: badge && head ? badgeRight - head.getBoundingClientRect().right : 0,
          badgePastView: badgeRight - view,
        };
      });
      expect(overflow.document, `${scheme} page overflow`).toBeLessThanOrEqual(0);
      expect(overflow.badgePastHead, `${scheme} badge past header`).toBeLessThanOrEqual(1);
      expect(overflow.badgePastView, `${scheme} badge past viewport`).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${artifactDir}/s10-320-${scheme}.png`, fullPage: true });
    }
  });
});