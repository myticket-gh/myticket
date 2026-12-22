import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

type Size = { width: number; height: number; label: string };

const phones: Size[] = [
  { width: 320, height: 568, label: "320x568" },
  { width: 375, height: 667, label: "375x667" },
  { width: 390, height: 844, label: "390x844" },
  { width: 430, height: 932, label: "430x932" },
  { width: 568, height: 320, label: "phone-landscape-568" },
  { width: 844, height: 390, label: "phone-landscape-844" },
  { width: 932, height: 430, label: "phone-landscape-932" },
];

const tablets: Size[] = [
  { width: 744, height: 1133, label: "ipad-744" },
  { width: 1133, height: 744, label: "ipad-744-landscape" },
  { width: 768, height: 1024, label: "ipad-768" },
  { width: 1024, height: 768, label: "ipad-768-landscape" },
  { width: 820, height: 1180, label: "ipad-820" },
  { width: 1180, height: 820, label: "ipad-820-landscape" },
  { width: 1024, height: 1366, label: "ipad-1024" },
  { width: 1366, height: 1024, label: "ipad-1366-landscape" },
];

const desktops: Size[] = [
  { width: 1280, height: 800, label: "1280" },
  { width: 1440, height: 900, label: "1440" },
  { width: 1920, height: 1080, label: "1920" },
  { width: 2560, height: 1440, label: "2560" },
];

const sizes = [...phones, ...tablets, ...desktops];

const axeSizes: Size[] = [
  { width: 320, height: 568, label: "320x568" },
  { width: 390, height: 844, label: "390x844" },
  { width: 768, height: 1024, label: "768x1024" },
  { width: 1440, height: 900, label: "1440x900" },
];

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page, label: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, label).toBeLessThanOrEqual(1);
}

test.describe("shared components", () => {
  test("axe in light and dark", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the size matrix runs in Chromium");
    test.setTimeout(180_000);
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of axeSizes) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/preview/components");
        await expect(page.getByRole("heading", { level: 1, name: "Tickets and payment" })).toBeVisible();
        await expectAccessible(page);
      }
    }
  });

  test("does not scroll sideways at the homepage sizes", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the size matrix runs in Chromium");
    test.setTimeout(120_000);
    expect(sizes).toHaveLength(19);
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: sizes[0]?.width ?? 320, height: sizes[0]?.height ?? 568 });
      await page.goto("/preview/components");
      for (const size of sizes) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await expectNoHorizontalScroll(page, `${scheme} ${size.label}`);
      }
    }
  });

  test("sheet and busy button stay still under reduced motion, and the toast does not fade", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "motion is checked in Chromium");
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/components");
    await page.getByRole("button", { name: "Open ticket details" }).click();
    const sheet = page.locator(".sc-sheet");
    await expect(sheet).toBeVisible();
    const sheetMotion = await sheet.evaluate((node) => {
      const style = getComputedStyle(node);
      return { duration: style.transitionDuration, transform: style.transform, animation: style.animationName };
    });
    expect(sheetMotion.duration === "0.12s" || sheetMotion.duration.startsWith("0.12s")).toBe(true);
    expect(sheetMotion.animation).toBe("none");
    expect(sheetMotion.transform === "none" || sheetMotion.transform === "matrix(1, 0, 0, 1, 0, 0)").toBe(true);

    const busy = page.getByRole("button", { name: "Loading…" });
    await expect(busy).toBeVisible();
    const spin = await busy.locator(".sc-spin").evaluate((node) => getComputedStyle(node).animationName);
    expect(spin).toBe("none");

    const toast = page.getByRole("status").filter({ hasText: "Saved to your phone." });
    const toastMotion = await toast.evaluate((node) => {
      const style = getComputedStyle(node);
      return { duration: style.transitionDuration, animation: style.animationName };
    });
    expect(toastMotion.duration === "0.12s" || toastMotion.duration.startsWith("0.12s")).toBe(true);
    expect(toastMotion.animation).toBe("none");
  });

  test("Help is at least 44 by 44 and the back control stays semibold", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/components");
    const help = page.locator(".sc-form-help a");
    const box = await help.boundingBox();
    expect(box, "Help link box").not.toBeNull();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const weight = await page.locator(".sc-back").evaluate((node) => getComputedStyle(node).fontWeight);
    expect(weight).toBe("600");
    const venue = page.locator(".sc-related-meta[title='Pavilion, Accra']");
    await expect(venue.first()).toHaveText("Pavilion, Accra");
  });

  test("Escape on the preview alert returns focus to the opener", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/components");
    const opener = page.getByRole("button", { name: "Review cancel hold" });
    await opener.click();
    await expect(page.getByRole("alertdialog", { name: "Cancel this hold?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("Escape and Close on checkout return focus to Get tickets", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-highlife");
    const opener = page.getByRole("button", { name: "Get tickets" });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Choose tickets" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    await opener.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});

test.describe("step 021 leftovers", () => {
  test("a missing event uses the site not-found shell and stays a 404", async ({ page }) => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 390, height: 844 });
      const response = await page.goto("/e/missing-event");
      expect(response?.status(), scheme).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("We cannot find that event");
      await expect(page.getByText("Check the link, or ask the host to send it again.")).toBeVisible();
      await expect(page.getByRole("link", { name: "My Ticket", exact: true })).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: "Browse events" })).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("the preview miss renders the site not-found shell", async ({ page }) => {
    const response = await page.goto("/preview/error-trigger");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
    await expect(page.getByRole("link", { name: "Go to homepage" })).toBeVisible();
    await expect(page.getByText("Preview error")).toHaveCount(0);
  });

  test("homepage does not prefetch unbuilt footer pages", async ({ page }) => {
    const unbuilt = new Set(["/free", "/featured", "/about", "/delete-my-data"]);
    const seen: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (unbuilt.has(path)) seen.push(request.url());
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.locator(".hm-foot").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    expect(seen).toEqual([]);
  });

  test("city buttons carry a city only when the URL names one", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/help?city=Kumasi");
    await page.locator(".hm-foot").getByRole("button", { name: /^Tema/ }).click();
    await expect(page).toHaveURL(/\/\?city=Tema$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tema");

    await page.goto("/help");
    await page.locator(".hm-foot").getByRole("button", { name: /^Accra/ }).click();
    await expect(page).toHaveURL(/\/$/);
    expect(new URL(page.url()).search).toBe("");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Accra");
  });

  test("a focused footer link clears the consent banner", async ({ page }) => {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/");
      const banner = page.locator(".mt-consent");
      await expect(banner).toBeVisible();
      const link = page.getByRole("link", { name: "Delete my data" });
      await link.focus();
      const reading = await link.evaluate((node) => {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        const width = Number.parseFloat(style.outlineWidth);
        const offset = Number.parseFloat(style.outlineOffset);
        const bannerBox = document.querySelector(".mt-consent")?.getBoundingClientRect();
        return {
          outlineBottom: rect.bottom + offset + width,
          bannerTop: bannerBox?.top ?? 0,
        };
      });
      expect(reading.outlineBottom, `${size.width}x${size.height}`).toBeLessThanOrEqual(reading.bannerTop + 0.5);
    }
  });
});
