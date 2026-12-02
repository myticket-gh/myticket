import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const phones = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
];

const desktops = [
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test.describe("door scanner", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
  });

  test("phones and iPads", async ({ page, browserName }) => {
    test.setTimeout(300_000);
    test.skip(browserName !== "webkit", "phones and iPads run on WebKit");
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of phones) {
        await page.setViewportSize(size);
        await page.goto("/gate/example");
        await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
        const black = await page.locator("main.gate").evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(black).toBe("rgb(0, 0, 0)");
        const box = await page.getByRole("button", { name: "Scan sample ticket" }).boundingBox();
        expect(box && box.height >= 56).toBeTruthy();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(1);
        await axe(page);
      }
    }
  });

  test("desktops", async ({ page, browserName }) => {
    test.setTimeout(180_000);
    test.skip(browserName !== "chromium", "desktops run on Chromium");
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of desktops) {
        await page.setViewportSize(size);
        await page.goto("/gate/example");
        await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
        await axe(page);
      }
    }
  });

  test("verdicts, backup lock, and the organiser count", async ({ page, browserName }) => {
    test.setTimeout(120_000);
    test.skip(browserName !== "chromium", "one browser is enough for the behaviour");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/organizer/events/e-highlife/gate");
    await expect(page.getByText("Checked in:")).toBeVisible();
    await expect(page.getByText("0")).toBeVisible();
    await expect(page.getByText("A".repeat(60))).toBeVisible();

    await page.goto("/gate/example");
    await page.getByRole("button", { name: "Scan sample ticket" }).click();
    await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
    await page.getByRole("button", { name: "Scan sample ticket" }).click();
    await expect(page.getByRole("heading", { name: "ALREADY SCANNED" })).toBeVisible();
    await page.getByRole("button", { name: "Scan another event" }).click();
    await expect(page.getByRole("heading", { name: "WRONG EVENT" })).toBeVisible();

    await page.getByRole("button", { name: "Find by name" }).click();
    await page.getByLabel("Guest name").fill("A".repeat(20));
    await expect(page.getByText("Ask for ID")).toBeVisible();
    await page.getByLabel("Guest name").fill("8891");
    await expect(page.getByRole("button", { name: "Check in 王伟" })).toBeVisible();
    await page.getByRole("button", { name: "Check in 王伟" }).click();
    await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
    await expect(page.getByText("Checked in by name")).toBeVisible();

    await page.getByRole("button", { name: "Backup code" }).click();
    const field = page.getByLabel("Backup code");
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await field.fill("ZZZZZZZZ");
      await page.getByRole("button", { name: "Check code" }).click();
    }
    await expect(page.getByRole("button", { name: "Code entry locked" })).toBeVisible();
    await page.getByRole("button", { name: "Scan sample ticket" }).click();
    await expect(page.getByRole("heading", { name: "ALREADY SCANNED" })).toBeVisible();

    await page.goto("/organizer/events/e-highlife/gate");
    await expect(page.getByText("Checked in:")).toBeVisible();
    await expect(page.locator("main").getByText("1", { exact: true })).toBeVisible();
    await expect(page.getByText("王伟")).toBeVisible();
    await expect(page.getByText("فاطمة")).toBeVisible();
    await expect(page.getByText("Akosua Adwoa Ọkọ")).toBeVisible();

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/gate/example");
      await page.getByRole("button", { name: "Scan sample ticket" }).click();
      await expect(page.getByRole("heading", { name: "VALID" })).toBeVisible();
      await axe(page);
      await page.getByRole("button", { name: "Scan sample ticket" }).click();
      await expect(page.getByRole("heading", { name: "ALREADY SCANNED" })).toBeVisible();
      await axe(page);
      await page.getByRole("button", { name: "Check an edited ticket" }).click();
      await expect(page.getByRole("heading", { name: "INVALID" })).toBeVisible();
      await axe(page);
    }
  });
});
