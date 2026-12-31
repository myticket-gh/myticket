import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { G1_STATES } from "../src/lib/events/preview";
import { expectPreviewReady } from "./preview-ready";

const AXE = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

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

export function registerEventPageAxeTests(part: 0 | 1) {
  test.describe("event page", () => {
    test.beforeEach(async ({ page }) => {
      await rememberConsent(page);
      await page.route("https://www.google.com/maps/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Map</title>" }),
      );
    });

    for (const scheme of ["light", "dark"] as const) {
      for (const [index, [id]] of G1_STATES.entries()) {
        // Earlier files contain other long sweeps; send more states to the later shards.
        if ((index % 5 < 2 ? 0 : 1) !== part) continue;
        test(`axe preview states ${scheme} ${id}`, async ({ page }) => {
          test.setTimeout(90_000);
          await page.emulateMedia({ colorScheme: scheme });
          for (const size of AXE) {
            await page.setViewportSize(size);
            const response = await page.goto(`/preview/g1/${id}`);
            if (id === "ev6") {
              expect(response?.status(), id).toBe(404);
              await expectPreviewReady(page, page.locator("html#__next_error__"), `${id} ${size.width}`, 404, "detached");
              await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
              await expect(page).toHaveTitle(/\S/);
            } else expect(response?.status(), `${id} ${size.width}`).toBe(200);
            if (id === "s03" || id === "s03-windows" || id === "s03m" || id === "n09" || id === "b8") {
              await expectPreviewReady(page, page.getByRole("dialog"), `${id} ${size.width}`, 200);
            }
            await expectAccessible(page);
          }
        });
      }
    }
  });
}
