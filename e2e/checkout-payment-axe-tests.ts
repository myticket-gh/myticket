import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { expectPreviewReady } from "./preview-ready";

const CHECKOUT_PREVIEW_IDS = [
  "s04",
  "s04c",
  "s04d",
  "tw1",
  "tw1-nomore",
  "tw2",
  "s04x",
  "s04h",
  "s04-debt",
  "nw2",
  "n07",
  "s05",
  "s05c",
  "s05g",
  "s05b",
  "s05-timeout",
  "s05-offline",
  "s05-otp",
  "s05-other",
  "n10",
  "m4z",
  "wo1",
  "wo2",
] as const;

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
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

export function registerCheckoutPaymentAxeTests(part: 0 | 1) {
  test.describe("checkout preview accessibility", () => {
    test.beforeEach(async ({ page }) => {
      await rememberConsent(page);
    });

    for (const scheme of ["light", "dark"] as const) {
      for (const [index, id] of CHECKOUT_PREVIEW_IDS.entries()) {
        if (index % 2 !== part) continue;
        test(`axe ${scheme} ${id}`, async ({ page }) => {
          test.setTimeout(90_000);
          await page.emulateMedia({ colorScheme: scheme });
          for (const size of AXE) {
            await page.setViewportSize(size);
            const response = await page.goto(`/preview/g1/${id}`);
            expect(response?.status(), `${id} ${size.width}`).toBe(200);
            const pagePending = id === "s05" || id === "s05c" || id === "s05g";
            const ready = id === "m4z"
              ? page.getByRole("heading", { name: "New coupon" })
              : pagePending
                ? page.locator(".ck-pending-page")
                : page.getByRole("dialog");
            await expectPreviewReady(page, ready, `${id} ${size.width}`, 200);
            await expectAccessible(page);
          }
        });
      }
    }
  });
}
