import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
});

for (const viewport of [
  { width: 320, height: 700 },
  { width: 1280, height: 800 },
]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`report form at ${viewport.width}px ${scheme}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/e/example-highlife");
      const opener = page.getByRole("button", { name: "Report this event" });
      await opener.scrollIntoViewIfNeeded();
      await opener.click();
      const form = page.getByRole("dialog", { name: "Report this event" }).getByRole("form", { name: "Report this event" });
      await expect(form).toBeVisible();
      await expect(form.getByRole("group", { name: "What is wrong?" })).toBeVisible();
      await expect(form.getByLabel("Details")).toBeVisible();
      await expect(form.getByLabel("How can we reach you? (optional)")).toBeVisible();
      const submit = form.getByRole("button", { name: "Send report" });
      const box = await submit.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      await form.getByRole("radio", { name: "Scam" }).check();
      await form.getByLabel("Details").fill("This listing asks people to pay outside the app.");
      await submit.click();
      await expect(page.getByRole("status")).toContainText("Report sent");
      await expect(page.getByText(/other reports|sales hold/i)).toHaveCount(0);
    });
  }
}

test("unsigned admin reports and sales holds go to sign-in", async ({ page }) => {
  await page.goto("/admin/reports");
  await expect(page).toHaveURL(/\/auth\/sign-in/);
  await page.goto("/admin/sales-holds");
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});
