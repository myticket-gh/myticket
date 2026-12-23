import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

type Size = { width: number; height: number; label: string };

function accraDayLabel(date: Date): string {
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Accra", weekday: "short" }).format(date);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Accra", day: "numeric" }).format(date);
  const month = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Accra", month: "short" }).format(date);
  return `${weekday} ${day} ${month}`;
}

function isoDateForListedDay(dayLabel: string): string {
  const now = new Date();
  for (let offset = 0; offset < 400; offset += 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset, 12));
    if (accraDayLabel(date).toLowerCase() === dayLabel.toLowerCase()) return date.toISOString().slice(0, 10);
  }
  throw new Error(`No upcoming date matches ${dayLabel}`);
}

function pickedDayLabel(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new Error(`Bad date ${isoDate}`);
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  const year = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Accra", year: "numeric" }).format(date);
  return `${accraDayLabel(date)} ${year}`;
}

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
  /^(?:\/|\/organizer|\/auth\/sign-in|\/find|\/e\/[a-z0-9-]+|#events|\/#sell|\/#weekend|\/search|\/events(?:\?price=free)?|\/category\/(?:music|nightlife|food|art|comedy|church|talk|sport|family)|\/help|\/pricing|\/featured|\/gate\/example|\/faqs|\/contact|\/refunds|\/report|\/terms|\/privacy|\/cookies|\/account\/delete)$/;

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

async function expectSettledSheet(locator: Locator, width: number) {
  await expect(locator).toHaveAttribute("data-open", "true");
  await expect.poll(async () => locator.evaluate((node) => getComputedStyle(node).transform)).toBe("none");
  if (width < 768) return;
  const delta = await locator.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return {
      x: Math.abs(box.left + box.width / 2 - window.innerWidth / 2),
      y: Math.abs(box.top + box.height / 2 - window.innerHeight / 2),
    };
  });
  expect(delta.x, "open sheet horizontal centre").toBeLessThanOrEqual(1);
  expect(delta.y, "open sheet vertical centre").toBeLessThanOrEqual(1);
}

async function expectOnScreen(page: Page, locator: Locator, label: string) {
  await expect(locator, label).toBeVisible();
  const box = await locator.boundingBox();
  const viewport = page.viewportSize();
  expect(box, label).not.toBeNull();
  expect(viewport, label).not.toBeNull();
  if (!box || !viewport) return;
  expect(box.x, `${label} left`).toBeGreaterThanOrEqual(-1);
  expect(box.y, `${label} top`).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width, `${label} right`).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height, `${label} bottom`).toBeLessThanOrEqual(viewport.height + 1);
}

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
  const heading = page.getByRole("heading", { level: 1, name: "What’s on in Accra", exact: true });
  await expect(heading, size.label).toBeVisible();
  const title = await heading.boundingBox();
  expect(title && title.y >= 0 && title.y + title.height <= size.height + 1, `${size.label} title`).toBeTruthy();
  const type = await page.evaluate(async () => {
    await document.fonts.ready;
    const h1 = document.querySelector("h1");
    const city = document.querySelector(".hm-city-name");
    const logo = document.querySelector(".hm-logo");
    if (!h1 || !city || !logo) return null;
    const headingStyle = getComputedStyle(h1);
    const cityStyle = getComputedStyle(city);
    const logoStyle = getComputedStyle(logo);
    return {
      headingSize: headingStyle.fontSize,
      citySize: cityStyle.fontSize,
      headingWeight: headingStyle.fontWeight,
      cityWeight: cityStyle.fontWeight,
      logoWeight: logoStyle.fontWeight,
      logoFamily: logoStyle.fontFamily,
      underline: cityStyle.textDecorationColor,
      searchFill: getComputedStyle(document.querySelector(".hm-search-open")!).backgroundColor,
    };
  });
  expect(type, size.label).not.toBeNull();
  expect(type?.citySize, size.label).toBe(type?.headingSize);
  expect(type?.cityWeight, size.label).toBe(type?.headingWeight);
  expect(Number(type?.headingWeight), size.label).toBe(700);
  expect(Number(type?.logoWeight), size.label).toBeGreaterThanOrEqual(600);
  expect(type?.logoFamily, size.label).toContain("Inter Home");
  expect(type?.underline, size.label).not.toBe("rgb(17, 17, 17)");
  expect(type?.searchFill, size.label).not.toBe("rgba(0, 0, 0, 0)");
  if (size.width < 768) {
    await expect(page.locator(".hm-nav-sell"), size.label).toBeHidden();
    await expect(page.locator(".hm-nav-signin"), size.label).toBeHidden();
  } else {
    await expect(page.locator(".hm-nav-sell"), size.label).toBeVisible();
    await expect(page.locator(".hm-nav-signin"), size.label).toBeVisible();
  }
  const edges = await page.evaluate(() => {
    const heading = document.querySelector("h1");
    if (!heading) return false;
    const box = heading.getBoundingClientRect();
    return box.left >= -1 && box.right <= window.innerWidth + 1;
  });
  expect(edges, `${size.label} heading edges`).toBeTruthy();
  const tight = await page.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll(".hm-nav a, .hm-nav button, .hm-city-btn, .hm-hero-copy .hm-btn, .hm-filter-btn, .hm-pill, .hm-cat, .hm-city-tile, .hm-show-all, .hm-icon-btn"),
    ];
    return nodes
      .filter((node) => {
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && (box.width < 43.5 || box.height < 43.5);
      })
      .map((node) => node.className);
  });
  expect(tight, `${size.label} touch targets ${tight.join(", ")}`).toEqual([]);
  const cat = await page.locator(".hm-cat").first().evaluate((node) => {
    const style = getComputedStyle(node);
    const name = node.querySelector(".hm-cat-name");
    const nameStyle = name ? getComputedStyle(name) : null;
    const icon = node.querySelector(".hm-cat-svg");
    const iconStyle = icon ? getComputedStyle(icon) : null;
    const tile = node.querySelector(".hm-cat-icon");
    const tileStyle = tile ? getComputedStyle(tile) : null;
    const list = getComputedStyle(node.closest(".hm-cats")!);
    return {
      tag: node.tagName,
      href: node.getAttribute("href"),
      background: style.backgroundColor,
      radius: style.borderRadius,
      border: style.borderTopWidth,
      transition: style.transitionDuration,
      minHeight: style.minHeight,
      weight: nameStyle?.fontWeight ?? "",
      clamp: nameStyle?.webkitLineClamp ?? "",
      columns: list.gridTemplateColumns.split(" ").filter(Boolean).length,
      overflow: list.overflowX,
      iconSize: iconStyle?.width ?? "",
      iconFill: iconStyle?.fill ?? "",
      tile: tileStyle?.width ?? "",
    };
  });
  expect(cat.tag, `${size.label} category control`).toBe("A");
  expect(cat.href, `${size.label} category href`).toMatch(/^\/category\/[a-z]+$/);
  expect(cat.background, `${size.label} category card`).not.toBe("rgba(0, 0, 0, 0)");
  expect(cat.radius, `${size.label} category radius`).toBe("16px");
  expect(cat.border, `${size.label} category border`).toBe("1px");
  expect(cat.transition, `${size.label} category motion`).toBe("0s");
  expect(cat.minHeight, `${size.label} category height`).toBe(size.width >= 768 ? "76px" : "64px");
  expect(Number(cat.weight), `${size.label} category weight`).toBe(600);
  expect(cat.clamp, `${size.label} category name`).toBe("2");
  expect(cat.iconSize, `${size.label} category icon`).toBe("22px");
  expect(cat.tile, `${size.label} category tile`).toBe(size.width >= 768 ? "52px" : "44px");
  expect(["none", "rgba(0, 0, 0, 0)"], `${size.label} category icon ${cat.iconFill}`).toContain(cat.iconFill);
  expect(cat.overflow, `${size.label} category scroll`).toBe("visible");
  const columns = size.width >= 1024 ? 3 : size.width >= 430 ? 2 : 1;
  expect(cat.columns, `${size.label} category columns`).toBe(columns);
  await expect(page.locator(".hm-o3"), `${size.label} hero stickers`).toHaveCount(0);
  const hero = await page.evaluate(() => {
    const section = document.querySelector(".hm-hero");
    const button = document.querySelector(".hm-hero-copy .hm-btn");
    const featured = document.querySelector(".hm-featured-card");
    const feedCard = document.querySelector("#weekend .hm-card, .hm-grid .hm-card");
    const feedPoster = feedCard?.querySelector(".hm-poster");
    const grid = document.querySelector(".hm-grid");
    const track = document.querySelector(".hm-track");
    const inputs = [...document.querySelectorAll(".hm-root input, .hm-root select, .hm-root textarea")];
    if (!section || !button) return null;
    const heroStyle = getComputedStyle(section);
    const buttonBox = button.getBoundingClientRect();
    const buttonStyle = getComputedStyle(button);
    return {
      stickers: document.querySelectorAll(".hm-o3").length,
      radius: heroStyle.borderRadius,
      background: heroStyle.backgroundColor,
      buttonHeight: buttonBox.height,
      buttonFont: buttonStyle.fontSize,
      featuredWidth: featured ? featured.getBoundingClientRect().width : 0,
      featuredPoster: featured?.querySelector(".hm-poster")?.getBoundingClientRect().width ?? 0,
      feedPoster: feedPoster ? feedPoster.getBoundingClientRect().width : 0,
      feedPosterHeight: feedPoster ? feedPoster.getBoundingClientRect().height : 0,
      feedRadius: feedPoster ? getComputedStyle(feedPoster).borderRadius : "",
      gridColumns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
      snap: track ? getComputedStyle(track).scrollSnapType : "",
      inputFonts: inputs.map((node) => getComputedStyle(node).fontSize),
      paidPlacements: document.body.innerText.includes("Paid placements"),
    };
  });
  expect(hero, size.label).not.toBeNull();
  expect(hero?.stickers, `${size.label} stickers`).toBe(0);
  expect(hero?.radius, `${size.label} hero radius`).toBe("0px");
  expect(hero?.buttonHeight, `${size.label} hero button`).toBeGreaterThanOrEqual(43.5);
  expect(hero?.buttonHeight, `${size.label} hero button max`).toBeLessThanOrEqual(44.5);
  expect(["15px", "16px"], `${size.label} hero button type ${hero?.buttonFont}`).toContain(hero?.buttonFont);
  for (const font of hero?.inputFonts ?? []) {
    expect(font, `${size.label} input font`).toBe("16px");
  }
  expect(hero?.paidPlacements, `${size.label} paid placements`).toBe(false);
  if (size.width < 768) {
    expect(hero?.featuredWidth, `${size.label} featured card`).toBeGreaterThanOrEqual(239);
    expect(hero?.featuredWidth, `${size.label} featured card`).toBeLessThanOrEqual(241);
    expect(hero?.feedPoster, `${size.label} feed thumb`).toBeGreaterThanOrEqual(87);
    expect(hero?.feedPoster, `${size.label} feed thumb`).toBeLessThanOrEqual(89);
    expect(hero?.feedPosterHeight, `${size.label} feed thumb height`).toBeGreaterThanOrEqual(87);
    expect(hero?.feedRadius, `${size.label} feed radius`).toBe("12px");
    expect(hero?.gridColumns, `${size.label} feed columns`).toBe(1);
  } else if (size.width < 960) {
    expect(hero?.gridColumns, `${size.label} tablet columns`).toBe(2);
  } else if (size.width < 1280) {
    expect(hero?.gridColumns, `${size.label} desktop columns`).toBe(3);
  } else {
    expect(hero?.gridColumns, `${size.label} wide columns`).toBe(4);
  }
  if (size.width < 960) {
    expect(hero?.snap, `${size.label} featured snap`).toContain("mandatory");
  }
  if (size.height <= 500) {
    const pad = await page.evaluate(() => {
      const panel = document.querySelector(".hm-hero")?.getBoundingClientRect();
      const heading = document.querySelector("h1")?.getBoundingClientRect();
      const button = document.querySelector(".hm-hero-copy .hm-btn")?.getBoundingClientRect();
      if (!panel || !heading || !button) return null;
      return { top: heading.top - panel.top, bottom: panel.bottom - button.bottom };
    });
    expect(pad && pad.top >= 16 && pad.bottom >= 12, `${size.label} hero padding ${JSON.stringify(pad)}`).toBe(true);
  }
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
    await expect(page.getByText("Example events. Not real.")).toHaveCount(0);
    await expect(page.locator(".hm-strip")).toHaveCount(0);
    const first = await page.evaluate(() => document.querySelector(".hm-root")?.firstElementChild?.tagName);
    expect(first).toBe("HEADER");
    await expect(page.getByText("Prices include all fees.").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Featured" })).toBeVisible();
    await expect(page.getByText("Paid placements")).toHaveCount(0);
    await expect(page.locator(".hm-feat-badge").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Show all" }).first()).toHaveAttribute("href", "/events");
    const showAll = await page.locator(".hm-show-all").first().evaluate((node) => {
      const style = getComputedStyle(node);
      return { decoration: style.textDecorationLine, weight: style.fontWeight };
    });
    expect(showAll.decoration).toBe("underline");
    expect(Number(showAll.weight)).toBeGreaterThanOrEqual(600);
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
    await expect(page.locator(".hm-example-badge")).toHaveCount(0);
    await expect(page.getByText("Example", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Example events", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(page.getByText("Highlife Night", { exact: true })).toBeVisible();
    await expect(page.getByText("Free Listening Session", { exact: true })).toBeVisible();
    await expect(page.getByText(/Example:/)).toHaveCount(0);
    const announced = await page.locator(".hm-root").evaluate((root) => {
      const bits = [root instanceof HTMLElement ? root.innerText : ""];
      for (const node of root.querySelectorAll("[aria-label], img")) {
        bits.push(node.getAttribute("aria-label") ?? "", node.getAttribute("alt") ?? "");
      }
      return bits.join("\n").toLowerCase();
    });
    expect(announced).not.toContain("example");
    const hrefs = await page.locator(".hm-root a[href]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
    for (const href of hrefs) expect(href ?? "", href ?? "").toMatch(allowedHref);
    await page.goto("/e/example-highlife");
    await expect(page.getByRole("heading", { name: "Highlife Night" })).toBeVisible();
    await page.goto("/e/example-listening");
    await expect(page.getByRole("heading", { name: "Free Listening Session" })).toBeVisible();
  });

  test("featured count clamps when a filter leaves one event", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the count is on screen below 960px");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const next = page.getByRole("button", { name: "Next featured event" });
    const previous = page.getByRole("button", { name: "Previous featured event" });
    await expect(previous).toHaveAttribute("aria-disabled", "true");
    await expect(next).toHaveAttribute("aria-disabled", "false");
    await next.click();
    await next.click();
    await expect(page.locator(".hm-f-count")).toHaveText("3 of 3");
    await expect(page.getByRole("button", { name: "Previous featured event" })).toHaveAttribute("aria-disabled", "false");
    await expect(page.getByRole("button", { name: "Next featured event" })).toHaveAttribute("aria-disabled", "true");
    await page.getByRole("button", { name: "Filters" }).click();
    await page.getByRole("dialog", { name: "Filters" }).getByRole("radio", { name: "Music" }).check();
    await expect(page.locator(".hm-f-controls")).toBeHidden();
  });

  test("filter choice shows a focus ring on the pill", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "focus ring is measured in Chromium");
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      await page.getByRole("button", { name: "Filters" }).click();
      const dialog = page.getByRole("dialog", { name: "Filters" });
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      const ring = await page.evaluate(() => {
        const active = document.activeElement;
        const label = active instanceof HTMLElement ? active.closest(".hm-choice") : null;
        if (!(label instanceof HTMLElement)) return null;
        const style = getComputedStyle(label);
        const sheet = label.closest(".hm-sheet");
        const behind = sheet instanceof HTMLElement ? getComputedStyle(sheet).backgroundColor : "";
        return { width: style.outlineWidth, style: style.outlineStyle, color: style.outlineColor, behind };
      });
      expect(ring, scheme).not.toBeNull();
      expect(Number.parseFloat(ring?.width ?? "0"), scheme).toBeGreaterThanOrEqual(2);
      expect(ring?.style, scheme).toBe("solid");
      expect(contrast(ring?.color ?? "", ring?.behind ?? ""), scheme).toBeGreaterThanOrEqual(3);
      await page.keyboard.press("Escape");
    }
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
    expect(colors).toEqual({ background: "rgb(53, 53, 53)", color: "rgb(255, 255, 255)" });
  });

  test("phone sheets trap focus and close", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "sheets run on WebKit");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const filters = page.getByRole("button", { name: "Filters" });
    await filters.click();
    const filterDialog = page.getByRole("dialog", { name: "Filters" });
    await expect(filterDialog).toBeVisible();
    await expect(filterDialog.getByRole("heading", { name: "Filters" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expectSheetTrap(page, "#hm-filter-sheet");
    await page.keyboard.press("Escape");
    await expect(filterDialog).toBeHidden();
    await expect(filters).toBeFocused();

    const menu = page.getByRole("button", { name: "Menu" });
    await menu.click();
    const menuDialog = page.getByRole("dialog", { name: "Menu" });
    await expect(menuDialog).toBeVisible();
    await expect(menuDialog.getByRole("heading", { name: "Menu" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expectSheetTrap(page, "#hm-menu-sheet");
    await page.keyboard.press("Tab");
    await expectSheetTrap(page, "#hm-menu-sheet");
    await page.keyboard.press("Escape");
    await expect(menuDialog).toBeHidden();
    await expect(menu).toBeFocused();

    const city = page.getByRole("button", { name: "Accra, change city" });
    await city.click();
    const cityDialog = page.getByRole("dialog", { name: "Choose a city" });
    await expect(cityDialog).toBeVisible();
    await expect(cityDialog.getByRole("heading", { name: "Choose a city" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expectSheetTrap(page, "#hm-city-sheet");
    await page.keyboard.press("Escape");
    await expect(cityDialog).toBeHidden();
    await expect(city).toBeFocused();
  });

  test("phone search focuses the field", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "phone search runs on WebKit");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.locator("#hm-search-sheet-input")).toBeFocused();
  });

  test("date field stays hidden until pick a date", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "the date field is checked on WebKit");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const listedDay = ((await page.locator(".hm-poster-date").first().textContent()) ?? "").trim();
    await page.getByRole("button", { name: "Filters" }).click();
    const dialog = page.getByRole("dialog", { name: "Filters" });
    const date = dialog.locator("input[type=date]");
    await expect(date).toHaveCount(0);
    for (const name of ["Today", "Tomorrow", "This weekend", "Any day"]) {
      await dialog.getByRole("radio", { name }).check();
      await expect(date).toHaveCount(0);
    }
    await dialog.getByRole("radio", { name: "Pick a date" }).check();
    await expect(dialog.getByText("Choose a day")).toBeVisible();
    await expect(dialog.getByText("mm/dd/yyyy")).toHaveCount(0);
    await expect(dialog.getByText("dd/mm/yyyy")).toHaveCount(0);
    await expect(date).toHaveAttribute("lang", "en-GB");
    await expect(date).toHaveAttribute("aria-label", "Pick a date, Choose a day");
    const presented = await date.evaluate((node) => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      const face = node.parentElement?.querySelector(".hm-date-face");
      const faceSize = face ? getComputedStyle(face).fontSize : "";
      const indicator = getComputedStyle(node, "::-webkit-calendar-picker-indicator");
      let rule = "";
      for (const sheet of document.styleSheets) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const item of rules) {
          if (item instanceof CSSStyleRule && item.selectorText.includes("calendar-picker-indicator")) rule = item.cssText;
        }
      }
      return {
        opacity: style.opacity,
        fontSize: style.fontSize,
        height: box.height,
        faceSize,
        indicatorPosition: indicator.position,
        rule: rule.replace(/\s+/g, ""),
      };
    });
    expect(presented.opacity).toBe("0");
    expect(presented.fontSize).toBe("16px");
    expect(presented.faceSize).toBe("16px");
    expect(presented.height).toBeGreaterThanOrEqual(44);
    expect(presented.rule).toContain("::-webkit-calendar-picker-indicator");
    expect(presented.rule).toContain("position:absolute");
    expect(presented.rule).toContain("inset:0");
    expect(presented.rule).toContain("width:100%");
    expect(presented.rule).toContain("height:100%");
    expect(presented.rule).toContain("opacity:0");
    expect(presented.rule).toContain("cursor:pointer");
    if (presented.indicatorPosition) expect(presented.indicatorPosition).toBe("absolute");
    const isoDate = isoDateForListedDay(listedDay);
    const picked = pickedDayLabel(isoDate);
    await date.fill(isoDate);
    await expect(dialog.getByText(picked)).toBeVisible();
    await expect(date).toHaveAttribute("aria-label", `Pick a date, ${picked}`);
    const show = await dialog.getByRole("button", { name: /^Show / }).innerText();
    expect(show).not.toBe("Show 0 events");
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`open city and filter sheets stay on screen ${scheme}`, async ({ page, browserName }) => {
      test.setTimeout(180_000);
      const sizes =
        browserName === "webkit"
          ? [
              { width: 744, height: 1133, label: "744" },
              { width: 768, height: 1024, label: "768" },
              { width: 820, height: 1180, label: "820" },
              { width: 1024, height: 1366, label: "1024" },
            ]
          : browserName === "chromium"
            ? [{ width: 1440, height: 900, label: "1440" }]
            : [];
      test.skip(sizes.length === 0, "sheets are checked on WebKit and Chromium");
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of sizes) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        const city = page.getByRole("button", { name: "Accra, change city" });
        await city.click();
        const cityDialog = page.locator("#hm-city-sheet");
        await expectSettledSheet(cityDialog, size.width);
        await expectOnScreen(page, cityDialog, `${scheme} ${size.label} city panel`);
        await expectOnScreen(page, cityDialog.getByRole("button", { name: "Close" }), `${scheme} ${size.label} city close`);
        await page.keyboard.press("Escape");
        await expect(cityDialog).toBeHidden();

        const filters = page.locator(".hm-filter-btn");
        if (size.width >= 1024) await filters.evaluate((node: HTMLButtonElement) => node.click());
        else await filters.click();
        const filterDialog = page.locator("#hm-filter-sheet");
        await expectSettledSheet(filterDialog, size.width);
        await expectOnScreen(page, filterDialog, `${scheme} ${size.label} filter panel`);
        await expectOnScreen(page, filterDialog.getByRole("button", { name: "Close" }), `${scheme} ${size.label} filter close`);
        await expectOnScreen(
          page,
          filterDialog.getByRole("button", { name: /^Show \d+ events?$/ }),
          `${scheme} ${size.label} filter show`,
        );
        await page.keyboard.press("Escape");
        await expect(filterDialog).toBeHidden();
      }
    });
  }

  test("reduced motion keeps the rings still", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "reduced motion is checked on WebKit");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const animation = await page.locator(".hm-ring").first().evaluate((node) => getComputedStyle(node).animationName);
    expect(animation).toBe("none");
    await page.getByRole("button", { name: "Filters" }).click();
    const sheetMotion = await page.locator("#hm-filter-sheet").evaluate((node) => getComputedStyle(node).transitionDuration);
    expect(sheetMotion).toBe("0s");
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
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const measured = await page.evaluate(() => {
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
        const box = document.querySelector("h1")?.getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          y: box ? box.y : null,
        };
      });
      expect(measured.overflow, `${size.width}`).toBeLessThanOrEqual(1);
      expect(measured.y !== null && measured.y >= 0 && measured.y < size.height, `${size.width} title`).toBeTruthy();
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
    await expect.poll(async () => page.locator(".hm-root").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(21, 21, 21)");
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(async () => page.locator(".hm-root").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(248, 248, 248)");
  });
});

const bannerSizes: Size[] = [
  { width: 320, height: 568, label: "320x568" },
  { width: 320, height: 501, label: "320x501" },
  { width: 390, height: 501, label: "390x501" },
  { width: 430, height: 501, label: "430x501" },
  { width: 360, height: 640, label: "360x640" },
  { width: 390, height: 844, label: "390x844" },
  { width: 568, height: 320, label: "568x320" },
  { width: 844, height: 390, label: "844x390" },
  { width: 399, height: 501, label: "399x501" },
  { width: 360, height: 501, label: "360x501" },
  { width: 400, height: 501, label: "400x501" },
  { width: 430, height: 530, label: "430x530" },
  { width: 430, height: 531, label: "430x531" },
  { width: 390, height: 679, label: "390x679" },
  { width: 390, height: 680, label: "390x680" },
  { width: 393, height: 501, label: "393x501" },
  { width: 394, height: 501, label: "394x501" },
  { width: 389, height: 501, label: "389x501" },
  { width: 431, height: 501, label: "431x501" },
  { width: 480, height: 501, label: "480x501" },
  { width: 600, height: 501, label: "600x501" },
  { width: 767, height: 843, label: "767x843" },
  { width: 767, height: 844, label: "767x844" },
  { width: 768, height: 501, label: "768x501" },
  { width: 900, height: 649, label: "900x649" },
  { width: 900, height: 650, label: "900x650" },
  { width: 1133, height: 711, label: "1133x711" },
  { width: 1133, height: 712, label: "1133x712" },
  { width: 2560, height: 914, label: "2560x914" },
  { width: 2560, height: 915, label: "2560x915" },
];

const bannerInsetSizes: Size[] = [
  { width: 320, height: 568, label: "320x568" },
  { width: 568, height: 320, label: "568x320" },
];

const spacingSizes: Array<Size & { inset: boolean }> = [
  { width: 320, height: 501, label: "320x501", inset: false },
  { width: 390, height: 501, label: "390x501", inset: false },
  { width: 430, height: 501, label: "430x501", inset: false },
  { width: 320, height: 568, label: "320x568", inset: true },
  { width: 568, height: 320, label: "568x320", inset: true },
];

const SHORT_NOTICE = "Help us improve with analytics?";
const FULL_NOTICE = "We use analytics to improve My Ticket. No personal details leave your device without consent.";

const TEXT_SPACING = `
  .mt-consent, .mt-consent * {
    line-height: 1.5 !important;
    letter-spacing: 0.12em !important;
    word-spacing: 0.16em !important;
  }
  .mt-consent p { margin-bottom: 2em !important; }
`;

function safeAreaInsets(size: Size) {
  if (size.width > size.height) return { top: 0, right: 47, bottom: 34, left: 47 };
  return { top: 34, right: 0, bottom: 34, left: 0 };
}

function compactNotice(size: { width: number; height: number }) {
  return (size.width <= 430 && size.height < 680) || (size.height <= 500 && size.width >= 480);
}

async function expectSheetTrap(page: Page, sheetId: string) {
  const trap = await page.evaluate((id) => {
    const sheet = document.querySelector(id);
    const active = document.activeElement;
    const hero = document.querySelector(".hm-hero-copy .hm-btn");
    return {
      inside: Boolean(sheet && active && sheet.contains(active)),
      heroInert: Boolean(hero && hero.closest("[inert]")),
    };
  }, sheetId);
  expect(trap.inside, sheetId).toBe(true);
  expect(trap.heroInert, `${sheetId} leaves the hero active`).toBe(true);
}

async function expectBannerClear(page: Page, label: string) {
  const banner = page.getByRole("dialog", { name: "Privacy choices" });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("button", { name: "Essential only" })).toBeVisible();
  await expect(banner.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  const covered = await page.evaluate(() => {
    const dialog = document.querySelector(".mt-consent")?.getBoundingClientRect();
    const heading = document.querySelector("h1")?.getBoundingClientRect();
    const lede = document.querySelector(".hm-lede")?.getBoundingClientRect();
    if (!dialog || !heading || !lede) return { heading: true, lede: true, headingBox: null, ledeBox: null, bannerBox: null };
    const hits = (box: DOMRect) =>
      box.bottom > dialog.top + 0.5 && box.top < dialog.bottom - 0.5 && box.right > dialog.left && box.left < dialog.right;
    const box = (node: DOMRect) => ({ top: Math.round(node.top), bottom: Math.round(node.bottom) });
    return { heading: hits(heading), lede: hits(lede), headingBox: box(heading), ledeBox: box(lede), bannerBox: box(dialog) };
  });
  expect(covered.heading, `${label} heading ${JSON.stringify(covered)}`).toBe(false);
  expect(covered.lede, `${label} lede ${JSON.stringify(covered)}`).toBe(false);
  const heroHit = await page.evaluate(() => {
    const btn = document.querySelector(".hm-hero-copy .hm-btn");
    if (!btn) return { ok: false, where: "missing" };
    const box = btn.getBoundingClientRect();
    const host = btn.parentElement?.getBoundingClientRect() ?? box;
    const left = Math.max(box.left, host.left);
    const right = Math.min(box.right, host.right);
    const top = Math.max(box.top, host.top);
    const bottom = Math.min(box.bottom, host.bottom);
    const insetX = Math.min(28, (right - left) / 2 - 2);
    const insetY = Math.min(8, (bottom - top) / 2 - 2);
    const points = [
      [left + insetX, top + insetY],
      [right - insetX, top + insetY],
      [left + insetX, bottom - insetY],
      [right - insetX, bottom - insetY],
      [(left + right) / 2, (top + bottom) / 2],
    ];
    for (const [x, y] of points) {
      const el = document.elementFromPoint(x, y);
      if (!el || !btn.contains(el)) {
        const where = el instanceof HTMLElement ? el.className : "none";
        return { ok: false, where };
      }
    }
    return { ok: true, where: "" };
  });
  expect(heroHit.ok, `${label} hero button ${heroHit.where}`).toBe(true);
  const clearance = await page.evaluate(() => {
    const banner = document.querySelector(".mt-consent")?.getBoundingClientRect();
    const explore = document.querySelector(".hm-hero-copy .hm-btn")?.getBoundingClientRect();
    if (!banner || !explore) return null;
    return banner.top - explore.bottom;
  });
  expect(clearance, `${label} gap`).not.toBeNull();
  expect(clearance ?? -1, `${label} gap ${clearance}`).toBeGreaterThanOrEqual(8);
  const notice = await page.evaluate(() => {
    const paragraph = document.querySelector(".mt-consent p");
    const shown = (selector: string) => {
      const el = document.querySelector(selector);
      return Boolean(el && getComputedStyle(el).display !== "none");
    };
    return {
      text: paragraph instanceof HTMLElement ? paragraph.innerText.trim() : "",
      short: shown(".mt-consent-short"),
      full: shown(".mt-consent-full"),
    };
  });
  const viewport = page.viewportSize();
  const compact = viewport ? compactNotice(viewport) : false;
  expect(notice.short, label).toBe(compact);
  expect(notice.full, label).toBe(!compact);
  expect(notice.text, label).toBe(compact ? SHORT_NOTICE : FULL_NOTICE);
  const bannerFit = await page.evaluate(() => {
    const dialog = document.querySelector(".mt-consent");
    if (!dialog) return { left: -1, right: 9999, view: 0, inner: 99 };
    const box = dialog.getBoundingClientRect();
    return {
      left: box.left,
      right: box.right,
      view: document.documentElement.clientWidth,
      inner: dialog.scrollWidth - dialog.clientWidth,
    };
  });
  expect(bannerFit.left, label).toBeGreaterThanOrEqual(-1);
  expect(bannerFit.right, label).toBeLessThanOrEqual(bannerFit.view + 1);
  expect(bannerFit.inner, label).toBeLessThanOrEqual(1);
  const bannerType = await page.evaluate(() => {
    const banner = document.querySelector(".mt-consent");
    const root = document.querySelector(".hm-root");
    const button = document.querySelector(".mt-consent-btn");
    const sell = document.querySelector(".hm-nav-sell");
    const menu = document.querySelector(".hm-nav-menu");
    const chrome = sell && getComputedStyle(sell).display !== "none" ? sell : menu;
    if (!banner || !root || !button || !chrome) return null;
    const paragraph = banner.querySelector("p");
    return {
      banner: getComputedStyle(banner).fontFamily,
      root: getComputedStyle(root).fontFamily,
      paragraph: paragraph ? getComputedStyle(paragraph).fontSize : "",
      button: getComputedStyle(button).fontSize,
      sell: getComputedStyle(chrome).fontSize,
      buttonHeight: button.getBoundingClientRect().height,
      sellHeight: chrome.getBoundingClientRect().height,
    };
  });
  expect(bannerType, label).not.toBeNull();
  expect(bannerType?.banner, label).toBe(bannerType?.root);
  expect(bannerType?.paragraph, label).toBe("15px");
  if (bannerType && (page.viewportSize()?.width ?? 0) >= 768) {
    expect(bannerType.button, label).toBe(bannerType.sell);
    expect(Math.abs(bannerType.buttonHeight - bannerType.sellHeight), label).toBeLessThanOrEqual(1);
  }
  await expectAccessible(page);
}

test.describe("homepage consent banner", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`does not cover the heading or lede ${scheme}`, async ({ page }) => {
      test.setTimeout(360_000);
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of bannerSizes) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        await expectBannerClear(page, `${scheme} ${size.label}`);
      }
    });
  }

  test("does not cover the hero when a safe-area inset is set", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "safe-area override is a Chromium emulation");
    test.setTimeout(180_000);
    const client = await page.context().newCDPSession(page);
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of bannerInsetSizes) {
        const insets = safeAreaInsets(size);
        await client.send("Emulation.setSafeAreaInsetsOverride", { insets });
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        const inset = await page.evaluate(() => {
          const probe = document.createElement("div");
          probe.style.paddingTop = "env(safe-area-inset-top)";
          probe.style.paddingRight = "env(safe-area-inset-right)";
          probe.style.paddingBottom = "env(safe-area-inset-bottom)";
          probe.style.paddingLeft = "env(safe-area-inset-left)";
          document.body.appendChild(probe);
          const style = getComputedStyle(probe);
          const value = {
            top: style.paddingTop,
            right: style.paddingRight,
            bottom: style.paddingBottom,
            left: style.paddingLeft,
          };
          probe.remove();
          return value;
        });
        expect(inset, `${scheme} ${size.label}`).toEqual({
          top: `${insets.top}px`,
          right: `${insets.right}px`,
          bottom: `${insets.bottom}px`,
          left: `${insets.left}px`,
        });
        await expectBannerClear(page, `${scheme} ${size.label} safe area`);
      }
    }
  });

  test("keeps the notice readable when text spacing is raised", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "safe-area override is a Chromium emulation");
    test.setTimeout(180_000);
    const client = await page.context().newCDPSession(page);
    const rows: string[] = [];
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of spacingSizes) {
        const label = `${scheme} ${size.label}${size.inset ? " inset" : ""}`;
        await client.send("Emulation.setSafeAreaInsetsOverride", {
          insets: size.inset ? safeAreaInsets(size) : { top: 0, right: 0, bottom: 0, left: 0 },
        });
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        await page.locator(".mt-consent").waitFor();
        await page.addStyleTag({ content: TEXT_SPACING });
        const reading = await page.evaluate(() => {
          const banner = document.querySelector(".mt-consent");
          const paragraph = banner?.querySelector("p");
          const explore = document.querySelector(".hm-hero-copy .hm-btn")?.getBoundingClientRect();
          if (!banner || !paragraph || !explore) return null;
          const box = banner.getBoundingClientRect();
          const note = paragraph.getBoundingClientRect();
          const buttons = [...banner.querySelectorAll("button")].map((button) => {
            const rect = button.getBoundingClientRect();
            const onScreen = rect.top >= -1 && rect.left >= -1 && rect.bottom <= window.innerHeight + 1 && rect.right <= window.innerWidth + 1;
            return onScreen;
          });
          const clipped = paragraph.scrollHeight > paragraph.clientHeight + 1 || banner.scrollHeight > banner.clientHeight + 1;
          return {
            text: paragraph instanceof HTMLElement ? paragraph.innerText.trim() : "",
            clipped,
            buttonsOnScreen: buttons.length === 2 && buttons.every(Boolean),
            hScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            gap: box.top - explore.bottom,
            noteTop: note.top,
            noteBottom: note.bottom,
          };
        });
        expect(reading, label).not.toBeNull();
        if (!reading) continue;
        expect(reading.clipped, label).toBe(false);
        expect(reading.hScroll, label).toBeLessThanOrEqual(1);
        expect(reading.buttonsOnScreen, label).toBe(true);
        expect(reading.text, label).toBe(compactNotice(size) ? SHORT_NOTICE : FULL_NOTICE);
        expect(reading.noteTop, label).toBeGreaterThanOrEqual(-1);
        expect(reading.noteBottom, label).toBeLessThanOrEqual((page.viewportSize()?.height ?? 0) + 1);
        let how = "gap";
        if (reading.gap < 8) {
          const after = await page.evaluate(() => {
            const explore = document.querySelector(".hm-hero-copy .hm-btn");
            const banner = document.querySelector(".mt-consent");
            if (!explore || !banner) return -999;
            const need = banner.getBoundingClientRect().top - 8;
            window.scrollBy(0, explore.getBoundingClientRect().bottom - need + 1);
            return banner.getBoundingClientRect().top - explore.getBoundingClientRect().bottom;
          });
          how = after >= 8 ? "scroll" : "blocked";
          expect(how, `${label} gap ${reading.gap}`).toBe("scroll");
          rows.push(`${label} gap ${reading.gap.toFixed(1)} after-scroll reachable`);
        } else {
          rows.push(`${label} gap ${reading.gap.toFixed(1)} clear`);
        }
      }
    }
    console.log(rows.join("\n"));
  });
});
