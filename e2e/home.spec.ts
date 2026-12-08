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

const allowedHref =
  /^(?:\/|\/organizer|\/auth\/sign-in|\/find|\/e\/example-highlife|\/e\/example-listening|#sell|#events|#weekend)$/;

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

async function expectHomeLayout(page: Page, size: Size) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, size.label).toBeLessThanOrEqual(1);
  const title = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(title && title.y >= 0 && title.y + title.height <= size.height + 1, `${size.label} title`).toBeTruthy();
  const edges = await page.evaluate(() => {
    const heading = document.querySelector("h1");
    if (!heading) return false;
    const box = heading.getBoundingClientRect();
    return box.left >= -1 && box.right <= window.innerWidth + 1;
  });
  expect(edges, `${size.label} heading edges`).toBeTruthy();
  const tight = await page.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll(".hm-nav a, .hm-nav button, .hm-city-btn, .hm-hero-copy .hm-btn, .hm-filter-btn, .hm-pill, .hm-cat, .hm-city-tile"),
    ];
    return nodes
      .filter((node) => {
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && (box.width < 43.5 || box.height < 43.5);
      })
      .map((node) => node.className);
  });
  expect(tight, `${size.label} touch targets ${tight.join(", ")}`).toEqual([]);
}

test.describe("homepage", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`phones and iPads ${scheme}`, async ({ page, browserName }) => {
      test.setTimeout(300_000);
      test.skip(browserName !== "webkit", "phones and iPads run on WebKit");
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of [...phones, ...tablets]) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.locator(".hm-hero input, .hm-hero form")).toHaveCount(0);
        await expectHomeLayout(page, size);
        await expectAccessible(page);
      }
    });

    test(`desktops ${scheme}`, async ({ page, browserName }) => {
      test.setTimeout(180_000);
      test.skip(browserName !== "chromium", "desktops run on Chromium");
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of desktops) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        await expect(page.locator(".hm-hero input, .hm-hero form")).toHaveCount(0);
        await expect(page.locator(".hm-search")).toBeVisible();
        await expectHomeLayout(page, size);
        await expectAccessible(page);
      }
    });
  }

  test("structure, prices, links and example pages", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "one browser is enough for content");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByText("Example events. Not real.")).toBeVisible();
    await expect(page.getByText("Prices include all fees.").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Featured" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "This weekend" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Browse by category" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /pick your interests/i })).toHaveCount(0);
    const order = await page.evaluate(() => {
      const hero = document.querySelector(".hm-hero");
      const featured = document.querySelector(".hm-featured");
      if (!hero || !featured) return false;
      return Boolean(hero.compareDocumentPosition(featured) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order).toBe(true);
    const headings = await page.evaluate(() => [...document.querySelectorAll("h1, h2, h3")].map((node) => node.tagName));
    expect(headings[0]).toBe("H1");
    const prices = await page.locator(".hm-price").allTextContents();
    expect(prices.length).toBeGreaterThan(0);
    for (const price of prices) {
      expect(price === "Free" || /^(?:From )?GH¢\u00a0[\d,]+\.\d{2}$/.test(price), price).toBe(true);
    }
    const cards = page.locator(".hm-card");
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThan(0);
    for (let index = 0; index < cardCount; index += 1) {
      await expect(cards.nth(index).getByText("Example", { exact: true })).toBeAttached();
    }
    const hrefs = await page.locator(".hm-root a[href]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
    for (const href of hrefs) expect(href ?? "", href ?? "").toMatch(allowedHref);
    await page.goto("/e/example-highlife");
    await expect(page.getByRole("heading", { name: "Example: Highlife Night" })).toBeVisible();
    await page.goto("/e/example-listening");
    await expect(page.getByRole("heading", { name: "Example: Free Listening Session" })).toBeVisible();
  });

  test("desktop filter popover returns focus", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "popover is the desktop filter");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const when = page.getByRole("button", { name: /When/ });
    await when.click();
    await expect(page.getByRole("group", { name: "When" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("group", { name: "When" })).toHaveCount(0);
    await expect(when).toBeFocused();
    const explore = page.locator(".hm-hero-copy .hm-btn");
    const colors = await explore.evaluate((node) => {
      const style = getComputedStyle(node);
      return { background: style.backgroundColor, color: style.color };
    });
    expect(colors).toEqual({ background: "rgb(17, 17, 17)", color: "rgb(255, 255, 255)" });
  });

  test("phone sheets trap focus and close", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "sheets run on WebKit");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const filters = page.getByRole("button", { name: "Filters" });
    await filters.click();
    const filterDialog = page.getByRole("dialog", { name: "Filters" });
    await expect(filterDialog).toBeVisible();
    await page.keyboard.press("Tab");
    const filterInside = await page.evaluate(() => document.querySelector("#hm-filter-sheet")?.contains(document.activeElement) ?? false);
    expect(filterInside).toBe(true);
    await page.keyboard.press("Escape");
    await expect(filterDialog).toBeHidden();
    await expect(filters).toBeFocused();

    const menu = page.getByRole("button", { name: "Menu" });
    await menu.click();
    const menuDialog = page.getByRole("dialog", { name: "Menu" });
    await expect(menuDialog).toBeVisible();
    await page.keyboard.press("Tab");
    const menuInside = await page.evaluate(() => document.querySelector("#hm-menu-sheet")?.contains(document.activeElement) ?? false);
    expect(menuInside).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menuDialog).toBeHidden();
    await expect(menu).toBeFocused();

    const city = page.getByRole("button", { name: "Accra, change city" });
    await city.click();
    const cityDialog = page.getByRole("dialog", { name: "Choose a city" });
    await expect(cityDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cityDialog).toBeHidden();
    await expect(city).toBeFocused();
  });

  test("reduced motion keeps the rings still", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "reduced motion is checked on WebKit");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const animation = await page.locator(".hm-ring").first().evaluate((node) => getComputedStyle(node).animationName);
    expect(animation).toBe("none");
    await page.getByRole("button", { name: "Filters" }).click();
    const open = await page.locator("#hm-filter-sheet").evaluate((node) => {
      const box = node.getBoundingClientRect();
      return box.top < window.innerHeight && box.bottom > 0 && box.height > 40;
    });
    expect(open).toBe(true);
  });

  test("worst-case text stays inside 320 and 390", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "narrow widths run on WebKit");
    for (const size of [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/");
      await page.evaluate(() => {
        const title = document.querySelector(".hm-title");
        if (title) {
          const long = "Accra Food and Wine Festival weekend with twelve chefs and a live highlife band tonight";
          title.textContent = long;
          title.setAttribute("title", long);
        }
        const one = document.querySelectorAll(".hm-title")[1];
        if (one) one.textContent = "Jo";
        const city = document.querySelector(".hm-city-name");
        if (city) city.textContent = "A very long city name that should stay inside the screen";
        document.querySelector(".hm-poster img")?.remove();
      });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${size.width}`).toBeLessThanOrEqual(1);
      const title = await page.getByRole("heading", { level: 1 }).boundingBox();
      expect(title && title.y >= 0 && title.y < size.height, `${size.width} title`).toBeTruthy();
    }
  });

  test("explicit theme overrides the system scheme", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "one browser is enough");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await expect.poll(async () => page.locator(".hm-root").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(17, 17, 17)");
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(async () => page.locator(".hm-root").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(247, 247, 247)");
  });
});

test.describe("homepage consent banner", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`does not cover the heading ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");
      const banner = page.getByRole("dialog", { name: "Privacy choices" });
      await expect(banner).toBeVisible();
      const overlap = await page.evaluate(() => {
        const heading = document.querySelector("h1")?.getBoundingClientRect();
        const dialog = document.querySelector(".mt-consent")?.getBoundingClientRect();
        if (!heading || !dialog) return true;
        return heading.bottom > dialog.top && heading.top < dialog.bottom;
      });
      expect(overlap).toBe(false);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    });
  }
});
