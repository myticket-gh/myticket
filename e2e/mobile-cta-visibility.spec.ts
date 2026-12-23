import { expect, test, type Locator, type Page } from "@playwright/test";

async function rememberConsent(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
}

async function expectFullyInViewport(page: Page, cta: Locator) {
  await expect(cta).toBeVisible();
  await expect(cta).toBeInViewport();
  await expect
    .poll(async () => {
      const box = await cta.boundingBox();
      const viewport = page.viewportSize();
      if (!box || !viewport) return false;
      return box.y >= 0 && box.y + box.height <= viewport.height;
    }, "primary CTA is fully inside the initial viewport")
    .toBe(true);
}

test.describe("mobile primary CTA visibility", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  test("c1l Save stays fully inside 390×1117", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1117 });
    await page.goto("/preview/g1/c1l");
    await expectFullyInViewport(page, page.getByRole("button", { name: "Save", exact: true }));
  });

  test("c1m Save stays fully inside 390×1170", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1170 });
    await page.goto("/preview/g1/c1m");
    await expectFullyInViewport(page, page.getByRole("button", { name: "Save dates and passes" }));
  });

  test("checkout Pay stays visible at 390×844", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/g1/s04");
    await expectFullyInViewport(page, page.getByRole("button", { name: /^Pay GH¢/ }));
  });
});
