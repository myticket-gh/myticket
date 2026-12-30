import { expect, test, type Page } from "@playwright/test";

async function dismissConsent(page: Page) {
  const essential = page.getByRole("button", { name: "Essential only" });
  try {
    await essential.waitFor({ state: "visible", timeout: 4000 });
    await essential.click();
  } catch {
    // Consent already stored for this browser context.
  }
}

async function scrollFully(page: Page) {
  await page.evaluate(async () => {
    const step = Math.max(240, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
}

async function expectNoFeaturedBadges(page: Page) {
  await expect(page.locator(".hm-feat-badge, .br-featured, .br-featured-dot, .sc-related-badge")).toHaveCount(0);
}

async function expectPostersLoaded(page: Page) {
  await scrollFully(page);
  await expect
    .poll(async () =>
      page.evaluate(() =>
        [...document.querySelectorAll("img")]
          .filter((img) => img.naturalWidth === 0)
          .map((img) => img.getAttribute("src")),
      ),
    )
    .toEqual([]);
}

test.describe("ux batch b", () => {
  test("desktop mouse drag changes the active hero card in the stacked deck", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "desktop mouse drag is checked in Chromium");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await dismissConsent(page);
    const deck = page.locator(".hm-hero-deck");
    await expect(deck).toBeVisible();
    await expect(page.locator(".hm-hero-cards .hm-sr")).toContainText("1 of 6");
    const front = deck.locator('.hm-hero-card[data-deck-pos="0"]');
    const box = await front.boundingBox();
    expect(box).toBeTruthy();
    const startX = (box?.x ?? 0) + (box?.width ?? 0) * 0.75;
    const endX = (box?.x ?? 0) + (box?.width ?? 0) * 0.15;
    const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.45;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(endX, y, { steps: 16 });
    await page.mouse.up();
    await expect(page.locator(".hm-hero-cards .hm-sr")).toContainText("2 of 6");
    await expect(page).toHaveURL("/");
    // Keyboard arrows on the front card cycle the deck too.
    await deck.locator('.hm-hero-card[data-deck-pos="0"]').focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".hm-hero-cards .hm-sr")).toContainText("1 of 6");
    await expect(deck.locator('.hm-hero-card[data-deck-pos="0"]')).toBeFocused();
    for (const [key, expected] of [["ArrowRight", "2 of 6"], ["ArrowRight", "3 of 6"], ["ArrowLeft", "2 of 6"], ["End", "6 of 6"], ["Home", "1 of 6"], ["ArrowLeft", "6 of 6"]]) {
      await page.keyboard.press(key!);
      await expect(page.locator(".hm-hero-cards .hm-sr")).toContainText(expected!);
      await expect(deck.locator('.hm-hero-card[data-deck-pos="0"]')).toBeFocused();
    }
  });

  test("mobile swipe changes the hero card and tapping the front card opens the event", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "mobile swipe is checked in WebKit");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissConsent(page);
    const deck = page.locator(".hm-hero-deck");
    await expect(deck).toBeVisible();
    const front = deck.locator('.hm-hero-card[data-deck-pos="0"]');
    const box = await front.boundingBox();
    expect(box).toBeTruthy();
    const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.4;
    const startX = (box?.x ?? 0) + (box?.width ?? 0) - 24;
    const endX = (box?.x ?? 0) + 24;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(endX, y, { steps: 12 });
    await page.mouse.up();
    await expect(page.locator(".hm-hero-cards .hm-sr")).toContainText("2 of 6");
    const card = deck.locator('.hm-hero-card[data-deck-pos="0"]');
    const href = await card.getAttribute("href");
    await card.click();
    await expect(page).toHaveURL(href ?? /\/e\//);
  });

  test("homepage, events, and music category have no Featured badges and no broken posters", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const route of ["/", "/events", "/category/music"]) {
      await page.goto(route);
      await dismissConsent(page);
      await expectNoFeaturedBadges(page);
      await expectPostersLoaded(page);
    }
  });
});
