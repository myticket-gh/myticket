import { expect, test, type Page } from "@playwright/test";

const sizes = [
  { width: 390, height: 844, label: "390x844" },
  { width: 1024, height: 600, label: "1024x600" },
  { width: 1440, height: 900, label: "1440x900" },
] as const;

const themes = ["light", "dark"] as const;

async function applyTheme(page: Page, theme: (typeof themes)[number]) {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((value) => {
    document.documentElement.setAttribute("data-theme", value);
  }, theme);
}

async function expectSignedOutNav(page: Page, width: number) {
  await expect(page.locator(".hm-nav")).toBeVisible();
  await expect(page.getByText("Your ticket", { exact: true })).toHaveCount(0);
  if (width < 768) {
    await expect(page.locator(".hm-nav-sell")).toBeHidden();
    await expect(page.locator(".hm-nav-signin")).toBeHidden();
    const header = await page.locator(".hm-nav-wrap").boundingBox();
    expect(header?.height ?? 999).toBeLessThanOrEqual(76);
    const rows = await page.locator(".hm-nav").evaluate((node) => {
      const items = [...node.querySelectorAll("a, button")].filter((item) => {
        const box = item.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      });
      const tops = items.map((item) => Math.round(item.getBoundingClientRect().top));
      return new Set(tops).size;
    });
    expect(rows).toBe(1);
  } else {
    await expect(page.locator(".hm-nav-sell")).toBeVisible();
    await expect(page.locator(".hm-nav-sell")).toHaveAttribute("href", "/organizer");
    await expect(page.locator(".hm-nav-signin")).toBeVisible();
    await expect(page.locator(".hm-nav-signin")).toHaveAttribute("href", "/auth/sign-in");
  }
  if (width >= 1024) {
    const search = page.locator(".hm-search");
    await expect(search).toBeVisible();
    const box = await search.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(120);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
  }
}

test.describe("batch C nav and dead ends", () => {
  for (const size of sizes) {
    for (const theme of themes) {
      test(`signed-out nav ${size.label} ${theme}`, async ({ page }) => {
        await applyTheme(page, theme);
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        await expectSignedOutNav(page, size.width);
      });
    }
  }

  test("full-screen opaque mobile menu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu).toBeVisible();
    const metrics = await menu.evaluate((node) => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return {
        height: box.height,
        background: style.backgroundColor,
        view: window.innerHeight,
      };
    });
    expect(metrics.height).toBeGreaterThan(metrics.view - 2);
    expect(metrics.background).not.toMatch(/rgba?\([^)]+,\s*0\.\d+\)/);
    await expect(menu.getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Sell tickets" })).toHaveAttribute("href", "/organizer");
    await menu.getByRole("button", { name: "Close" }).click();
    await expect(menu).toBeHidden();
  });

  test("organizer featured and empty search are not dead ends", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/organizer");
    await expect(page.locator(".hm-nav").first()).toBeVisible();
    await expect(page.getByText("running locally")).toHaveCount(0);
    const organizerGate = page.getByRole("heading", { name: "Your events" });
    if (await organizerGate.count()) {
      await expect(organizerGate).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: /Back|Browse events/ })).toBeVisible();
      const signIn = page.locator('a[href*="returnTo=%2Forganizer"]');
      if (await signIn.count()) await expect(signIn.first()).toBeVisible();
      const tiles = page.locator(".hm-org-tile");
      if (await tiles.count()) {
        await expect(tiles).toHaveCount(5);
        await expect(page.getByRole("link", { name: /My events/ })).toBeVisible();
      }
    } else {
      await expect(page.getByRole("heading", { name: /Akwaaba|My events|Your events/ })).toBeVisible();
    }

    await page.goto("/featured");
    await expect(page.locator(".hm-nav")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Get featured" })).toBeVisible();
    await expect(page.getByRole("link", { name: "← Back" })).toBeVisible();
    const featuredBtn = page.getByRole("link", { name: "Open Featured slots" });
    const featuredBox = await featuredBtn.boundingBox();
    expect(featuredBox?.width ?? 9999).toBeLessThan(420);

    await page.goto("/search");
    await expect(page.getByRole("heading", { name: "Search events" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "What’s on in Accra" })).toHaveCount(0);
    await expect(page.locator("#search-land-q")).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "This weekend" })).toBeVisible();
  });

  test("filter sheet footer keeps Clear all and Show results on one row", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/events");
    await page.getByRole("button", { name: /^Filters/ }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    const clear = sheet.getByRole("button", { name: "Clear all" });
    const show = sheet.getByRole("button", { name: "Show results" });
    await expect(clear).toBeVisible();
    await expect(show).toBeVisible();
    const layout = await sheet.evaluate((node) => {
      const foot = node.querySelector(".br-sheet-foot");
      const clearBtn = [...node.querySelectorAll("button")].find((item) => item.textContent === "Clear all");
      const showBtn = [...node.querySelectorAll("button")].find((item) => item.textContent === "Show results");
      if (!foot || !clearBtn || !showBtn) return null;
      const footBox = foot.getBoundingClientRect();
      const clearBox = clearBtn.getBoundingClientRect();
      const showBox = showBtn.getBoundingClientRect();
      return {
        sameRow: Math.abs(clearBox.top - showBox.top) <= 2,
        overflow: foot.scrollWidth - foot.clientWidth,
        clearRight: clearBox.right,
        showLeft: showBox.left,
        footRight: footBox.right,
        showRight: showBox.right,
      };
    });
    expect(layout).not.toBeNull();
    expect(layout?.sameRow).toBe(true);
    expect(layout?.overflow ?? 99).toBeLessThanOrEqual(1);
    expect((layout?.showRight ?? 9999) <= (layout?.footRight ?? 0) + 1).toBe(true);
    expect((layout?.clearRight ?? 0) <= (layout?.showLeft ?? 0) + 1).toBe(true);
  });

  test("sign-in page hides the header Sign in button", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/auth/sign-in");
    await expect(page.locator(".hm-nav")).toHaveCount(1);
    await expect(page.locator(".hm-nav-signin")).toHaveCount(0);
    const sheet = page.locator(".af-root");
    await expect(sheet).toBeVisible();
    const chrome = await page.locator(".af-sitehead").boundingBox();
    expect(chrome?.height ?? 9999).toBeLessThan(160);
    await expect(page.getByRole("heading", { name: "Sign in or create an account" })).toBeInViewport();
  });
});
