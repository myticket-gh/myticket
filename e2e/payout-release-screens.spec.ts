import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const artifactDir = "/opt/cursor/artifacts";

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test.describe("payout release screens", () => {
  test.setTimeout(300_000);

  test("po3, db1, db2, db3, rp1w and oe4 in light and dark", async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
    mkdirSync(artifactDir, { recursive: true });
    const screens = [
      { path: "/preview/payout-failed", heading: "Payouts", file: "po3", alert: "didn't go through" },
      { path: "/preview/money-owed", heading: "Money owed", file: "db1", alert: "While you owe" },
      { path: "/preview/sales-paused-debt", heading: "Rooftop New Year", file: "db2", alert: "Sales paused" },
      { path: "/preview/pay-back", heading: "Pay it back", file: "db3", alert: "to confirm" },
      { path: "/preview/refund-progress", heading: "Refunds", file: "rp1w", alert: "Refund in progress" },
      { path: "/preview/payout-sent", heading: "Payout sent", file: "oe4", alert: "MT-PO-7Q2K" },
    ];
    await page.goto("/organizer/payouts");
    for (const label of ["Held", "Paid", "In review", "Recovered"]) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const viewport of [
        { width: 390, height: 844, tag: "phone" },
        { width: 1280, height: 900, tag: "desktop" },
      ]) {
        await page.setViewportSize(viewport);
        for (const screen of screens) {
          await page.goto(screen.path);
          await expect(page.getByRole("heading", { level: 1, name: screen.heading })).toBeVisible();
          await expect(page.getByText(screen.alert).first()).toBeVisible();
          const emails = (await page.locator("body").innerText()).match(/[\w.+-]+@[\w.-]+/g) ?? [];
          expect(emails).toEqual(screen.file === "oe4" ? ["hello@myticket.gh"] : []);
          await expectAccessible(page);
          await page.screenshot({
            path: `${artifactDir}/${screen.file}-${viewport.tag}-${scheme}-${testInfo.project.name}.png`,
            fullPage: true,
          });
        }
      }
    }
  });
});
