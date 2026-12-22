import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const mobile = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };

async function dismissConsent(page: Page) {
  const essential = page.getByRole("button", { name: "Essential only" });
  try {
    await essential.waitFor({ state: "visible", timeout: 4000 });
    await essential.click();
  } catch {
    // Consent already stored for this browser context.
  }
}

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("browse routes", () => {
  test("all events page lists events and keeps filters in the URL", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/events");
    await dismissConsent(page);
    await expect(page.getByRole("heading", { level: 1, name: "All events" })).toBeVisible();
    await expect(page.locator(".br-card").first()).toBeVisible();
    await page.getByRole("button", { name: "Date" }).click();
    await page.getByRole("option", { name: "This weekend" }).click();
    await expect(page).toHaveURL(/when=weekend/);
    await page.getByRole("link", { name: "Popular" }).click();
    await expect(page).toHaveURL(/sort=popular/);
    await expect(page).toHaveTitle(/All events/);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page);
  });

  test("category page uses the canonical slug and 404s unknown slugs", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/category/music");
    await dismissConsent(page);
    await expect(page.getByRole("heading", { level: 1, name: "Music" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Date" })).toBeVisible();
    await expect(page.getByRole("button", { name: "City" })).toBeVisible();
    await page.getByRole("button", { name: "City" }).click();
    await page.getByRole("option", { name: "Kumasi" }).click();
    await expect(page).toHaveURL(/\/category\/music\?city=kumasi/);
    await expect(page).toHaveTitle(/Music events/);
    await expectNoAxeViolations(page);

    const missing = await page.goto("/category/not-a-real-category");
    expect(missing?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  });

  test("search listing uses simplified desktop filter pills", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/search?q=afrobeats");
    await dismissConsent(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("afrobeats");
    await expect(page.getByRole("button", { name: "Date" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Price" })).toBeVisible();
    await expect(page.locator(".br-filters-desktop").getByRole("button", { name: "Accra" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Category" })).toBeVisible();
    const thumb = page.locator(".br-thumb").first();
    await expect(thumb).toBeVisible();
    const columns = await page.locator(".br-list").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(4);
    await expectNoAxeViolations(page);
  });

  test("mobile search opens one filter sheet with 44px show results", async ({ page }) => {
    await page.setViewportSize(mobile);
    await page.goto("/search?q=afrobeats");
    await dismissConsent(page);
    await expect(page.getByRole("button", { name: /Filters/ })).toBeVisible();
    const thumb = page.locator(".br-thumb").first();
    await expect(thumb).toBeVisible();
    const box = await thumb.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(86);
    expect(box?.width).toBeLessThanOrEqual(90);
    expect(box?.height).toBeGreaterThanOrEqual(86);
    expect(box?.height).toBeLessThanOrEqual(90);

    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "When" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Price" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "City" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Category" })).toBeVisible();
    const show = sheet.getByRole("button", { name: "Show results" });
    const showBox = await show.boundingBox();
    expect(showBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await sheet.getByRole("button", { name: "This weekend" }).click();
    await show.click();
    await expect(page).toHaveURL(/when=weekend/);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page);
  });

  test("mobile events and category pages stay usable at 390x844", async ({ page }) => {
    await page.setViewportSize(mobile);
    await page.goto("/events");
    await dismissConsent(page);
    await expect(page.getByRole("heading", { level: 1, name: "All events" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Filters/ })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.goto("/category/comedy");
    await dismissConsent(page);
    await expect(page.getByRole("heading", { level: 1, name: "Comedy" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Date" })).toBeVisible();
    await expect(page.getByRole("button", { name: "City" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page);
  });

  test("featured cards show a frosted Featured badge", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/events?sort=popular");
    await dismissConsent(page);
    const badge = page.locator(".br-featured").first();
    await expect(badge).toBeVisible();
    await expect(badge).toContainText("Featured");
    await expect(badge.locator(".br-featured-dot")).toBeVisible();
  });

  test("listing search keeps the ds-q field and a custom date across submit", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/search?q=afrobeats&when=date&date=2026-12-24");
    await dismissConsent(page);
    await expect(page.locator("#ds-q")).toHaveValue("afrobeats");
    await page.locator("#ds-q").fill("highlife");
    await page.locator("#ds-q").press("Enter");
    await expect(page).toHaveURL(/q=highlife/);
    await expect(page).toHaveURL(/when=date/);
    await expect(page).toHaveURL(/date=2026-12-24/);
  });

  test("open desktop filter menus pass axe and dismiss with Escape or outside click", async ({ page }) => {
    await page.setViewportSize(desktop);
    await page.goto("/events");
    await dismissConsent(page);

    const date = page.locator(".br-filters-desktop").getByRole("button", { name: "Date" });
    await date.click();
    const menu = page.getByRole("listbox", { name: "When" });
    await expect(menu).toBeVisible();
    await expect(page.getByRole("listbox")).toHaveCount(1);
    await expect(menu.getByRole("option", { name: "This weekend" })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(date).toBeFocused();

    await date.click();
    await expect(page.getByRole("listbox", { name: "When" })).toBeVisible();
    await page.getByRole("heading", { level: 1, name: "All events" }).click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(date).toBeFocused();
  });

  test("open mobile category menus pass axe at 390x844", async ({ page }) => {
    await page.setViewportSize(mobile);
    await page.goto("/category/music");
    await dismissConsent(page);
    await page.getByRole("button", { name: "Date" }).click();
    await expect(page.getByRole("listbox")).toHaveCount(1);
    await expect(page.getByRole("option", { name: "Today" })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Date" })).toBeFocused();

    await page.getByRole("button", { name: "Date" }).click();
    await page.getByRole("option", { name: "Today" }).click();
    await expect(page).toHaveURL(/when=today/);
    await expectNoHorizontalScroll(page);
  });
});
