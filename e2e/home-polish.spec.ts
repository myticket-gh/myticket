import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TEXT_SPACING = `
  html {
    line-height: 1.5 !important;
    letter-spacing: 0.12em !important;
    word-spacing: 0.16em !important;
  }
  p { margin-bottom: 2em !important; }
`;

function channel(value: number): number {
  const unit = value / 255;
  return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
}

function contrast(foreground: string, background: string): number {
  const read = (color: string) => {
    const parts = color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [];
    if (parts.length < 3) return 0;
    return 0.2126 * channel(parts[0] ?? 0) + 0.7152 * channel(parts[1] ?? 0) + 0.0722 * channel(parts[2] ?? 0);
  };
  const lighter = Math.max(read(foreground), read(background));
  const darker = Math.min(read(foreground), read(background));
  return (lighter + 0.05) / (darker + 0.05);
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page, label: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, label).toBeLessThanOrEqual(1);
}

test.describe("homepage links and search", () => {
  test("every homepage link is a real destination", async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const hrefs = await page.locator("a[href]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") ?? ""));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(href, href).not.toBe("#");
    const paths = [...new Set(hrefs.map((href) => new URL(href, "http://127.0.0.1").pathname))];
    for (const path of paths) {
      const response = await request.get(path);
      expect([200, 404], path).toContain(response.status());
      if (response.status() === 404) {
        expect(await response.text(), path).toContain("Page not found");
      }
    }
    const hashes = hrefs.filter((href) => href.startsWith("#"));
    for (const href of hashes) {
      await expect(page.locator(href), href).toHaveCount(1);
    }
  });

  test("Enter in the header search keeps the query on the results page", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.locator("#hm-search").fill('highlife <script>alert("x")</script>');
    await page.locator("#hm-search").press("Enter");
    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText('highlife <script>alert("x")</script>');
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toHaveCount(0);
    const html = await page.content();
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain('<script>alert("x")</script>');
  });

  test("Enter in the search sheet keeps the query", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Search" }).click();
    await page.locator("#hm-search-sheet-input").fill("Kumasi");
    await page.locator("#hm-search-sheet-input").press("Enter");
    await expect(page).toHaveURL(/\/search\?q=Kumasi$/);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toHaveCount(0);
    await expect(page.locator("#ds-q")).toHaveValue("Kumasi");
  });

  test("a suggestion click stays on the homepage", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Search" }).click();
    const suggestion = page.locator("#hm-search-sheet .hm-sheet-nav button").first();
    await expect(suggestion).toBeVisible();
    await suggestion.click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("dialog", { name: "Search" })).toBeHidden();
  });
});

test.describe("not-found page", () => {
  test("Explore and Browse events open search results", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Explore", exact: true }).click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toHaveCount(0);
    await expect(page.getByText(/We couldn't find a page for/)).toHaveCount(0);

    await page.goto("/");
    await page.getByRole("link", { name: "Browse events", exact: true }).click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toHaveCount(0);

    for (const path of ["/search", "/search?q=", "/search?q=%20"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/search/);
      await expect(page.getByRole("heading", { level: 1, name: "Page not found" }), path).toHaveCount(0);
      await expect(page.getByText(/We couldn't find a page for/), path).toHaveCount(0);
    }
  });

  test("returns 404 and stays clean in light and dark", async ({ page }) => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const response = await page.goto("/about");
      expect(response?.status(), scheme).toBe(404);
      await expect(page).toHaveTitle("Page not found");
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
      await expect(page.getByRole("link", { name: "Go to homepage" })).toHaveAttribute("href", "/");
      await expect(page.getByRole("link", { name: "Explore events" })).toHaveAttribute("href", "/#events");
      await expectAccessible(page);
      for (const width of [320, 390, 1440]) {
        const height = width === 1440 ? 900 : 844;
        await page.setViewportSize({ width, height });
        await expectNoHorizontalScroll(page, `${scheme} ${width}`);
      }
    }
  });
});

test.describe("error page", () => {
  test("the local trigger renders Try again and is absent without it", async ({ page }) => {
    const missing = await page.goto("/preview/error-trigger");
    expect(missing?.status()).toBe(404);
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/preview/error-trigger?trigger=1");
      await expect(page.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Go to homepage" })).toBeVisible();
      await expect(page.getByText("Preview error")).toHaveCount(0);
      await expectAccessible(page);
      await expectNoHorizontalScroll(page, scheme);
    }
    await page.getByRole("link", { name: "Go to homepage" }).click();
    await expect(page).toHaveURL("/");
  });
});

test.describe("consent focus and nav spacing", () => {
  test("the focus ring stays on screen and contrasts on both buttons", async ({ page }) => {
    const rows: string[] = [];
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 390, height: 501 });
      await page.goto("/");
      const banner = page.getByRole("dialog", { name: "Privacy choices" });
      await expect(banner).toBeVisible();
      const padding = await banner.evaluate((node) => getComputedStyle(node).padding);
      expect(padding, scheme).toBe("8px 12px");
      for (const name of ["Essential only", "Allow analytics"] as const) {
        const button = banner.getByRole("button", { name });
        await button.focus();
        const reading = await button.evaluate((node) => {
          const style = getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          const width = Number.parseFloat(style.outlineWidth);
          const offset = Number.parseFloat(style.outlineOffset);
          const card = node.closest(".mt-consent");
          const cardStyle = card ? getComputedStyle(card) : null;
          return {
            outline: style.outlineColor,
            width,
            offset,
            bottom: rect.bottom + offset + width,
            top: rect.top - offset - width,
            left: rect.left - offset - width,
            right: rect.right + offset + width,
            viewHeight: window.innerHeight,
            viewWidth: window.innerWidth,
            card: cardStyle?.backgroundColor ?? "",
            fill: style.backgroundColor,
          };
        });
        expect(reading.bottom, `${scheme} ${name}`).toBeLessThanOrEqual(reading.viewHeight + 0.5);
        expect(reading.top, `${scheme} ${name}`).toBeGreaterThanOrEqual(-0.5);
        expect(reading.left, `${scheme} ${name}`).toBeGreaterThanOrEqual(-0.5);
        expect(reading.right, `${scheme} ${name}`).toBeLessThanOrEqual(reading.viewWidth + 0.5);
        const againstCard = contrast(reading.outline, reading.card);
        const againstFill = contrast(reading.outline, reading.fill);
        expect(againstCard, `${scheme} ${name} card ${againstCard.toFixed(2)} fill ${againstFill.toFixed(2)}`).toBeGreaterThanOrEqual(3);
        rows.push(`${scheme} ${name} outline ${reading.outline} card ${reading.card} ${againstCard.toFixed(2)} fill ${reading.fill} ${againstFill.toFixed(2)}`);
      }
    }
    console.log(rows.join("\n"));
  });

  test("the footer clears the consent banner at the end of the page", async ({ page }) => {
    test.setTimeout(60_000);
    const sizes = [
      { width: 320, height: 501, label: "320x501" },
      { width: 390, height: 501, label: "390x501" },
      { width: 390, height: 844, label: "390x844" },
      { width: 431, height: 501, label: "431x501" },
      { width: 844, height: 390, label: "844x390" },
      { width: 1024, height: 768, label: "1024x768" },
      { width: 1440, height: 900, label: "1440x900" },
    ];
    for (const path of ["/", "/events"]) {
      for (const size of sizes) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(path);
        await page.locator(".mt-consent").waitFor();
        await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue("--mt-consent-reserve").trim() !== "");
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const gap = await page.evaluate(() => {
          const links = [...document.querySelectorAll(".hm-foot a")];
          const last = links[links.length - 1];
          const banner = document.querySelector(".mt-consent");
          if (!last || !banner) return null;
          return banner.getBoundingClientRect().top - last.getBoundingClientRect().bottom;
        });
        expect(gap, `${path} ${size.label}`).not.toBeNull();
        expect(gap ?? -1, `${path} ${size.label} gap ${gap}`).toBeGreaterThanOrEqual(8);
      }
    }
  });

  test("320px nav does not scroll sideways under text spacing", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "text spacing is checked in one browser");
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    await expect(page.locator(".hm-nav")).toHaveCount(1);
    await page.addStyleTag({ content: TEXT_SPACING });
    await expectNoHorizontalScroll(page, "320 text spacing");
    const nav = await page.locator(".hm-nav").evaluate((node) => {
      const box = node.getBoundingClientRect();
      return { right: box.right, view: window.innerWidth };
    });
    expect(nav.right).toBeLessThanOrEqual(nav.view + 1);
  });
});
