import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
});

test("unsigned admin payouts go to sign-in at 320px and desktop, light and dark", async ({ page }) => {
  for (const viewport of [
    { width: 320, height: 700 },
    { width: 1280, height: 800 },
  ]) {
    for (const scheme of ["light", "dark"] as const) {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/admin/payouts");
      await expect(page).toHaveURL(/\/auth\/sign-in/);
    }
  }
});
