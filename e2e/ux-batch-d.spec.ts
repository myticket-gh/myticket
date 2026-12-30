import { expect, test, type Page } from "@playwright/test";

const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 800 };
const shortDesktop = { width: 1024, height: 600 };
const themes = ["light", "dark"] as const;
const eventPath = "/e/example-highlife";

async function applyTheme(page: Page, theme: (typeof themes)[number]) {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((value) => {
    localStorage.setItem("myticket_consent", "declined");
    localStorage.setItem("myticket-appearance", value);
    document.documentElement.setAttribute("data-theme", value);
  }, theme);
}

async function footerType(page: Page) {
  return page.evaluate(() => {
    const heading = document.querySelector(".hm-foot h2");
    const link = document.querySelector(".hm-foot a");
    if (!heading || !link) return null;
    const headingStyle = getComputedStyle(heading);
    const linkStyle = getComputedStyle(link);
    return {
      headingSize: Number.parseFloat(headingStyle.fontSize),
      headingWeight: Number.parseInt(headingStyle.fontWeight, 10),
      headingTracking: headingStyle.letterSpacing,
      headingColor: headingStyle.color,
      linkSize: Number.parseFloat(linkStyle.fontSize),
      linkWeight: Number.parseInt(linkStyle.fontWeight, 10),
      linkColor: linkStyle.color,
    };
  });
}

async function gutterBox(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, selector).toBeTruthy();
  const view = page.viewportSize();
  expect(view).toBeTruthy();
  return {
    left: box!.x,
    right: (view?.width ?? 0) - (box!.x + box!.width),
  };
}

async function expectControlMetrics(page: Page, label: string) {
  const misses = await page.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll("button, input, select, textarea"),
    ] as HTMLElement[];
    const bad: string[] = [];
    for (const node of nodes) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const box = node.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) continue;
      const tag = node.tagName.toLowerCase();
      const type = node instanceof HTMLInputElement ? node.type : "";
      if (type === "hidden" || type === "checkbox" || type === "radio") continue;
      if (box.height + 0.5 < 44) {
        bad.push(`${tag}${type ? `[${type}]` : ""} height ${box.height.toFixed(1)}`);
      }
      if (tag === "input" || tag === "select" || tag === "textarea") {
        const size = Number.parseFloat(style.fontSize);
        if (size + 0.01 < 16) bad.push(`${tag} font-size ${size}`);
      }
    }
    return bad;
  });
  expect(misses, label).toEqual([]);
}

test.describe("ux batch d", () => {
  for (const size of [
    { ...phone, label: "390x844" },
    { ...desktop, label: "1280x800" },
  ]) {
    for (const theme of themes) {
      test(`footer headings stay distinct from links ${size.label} ${theme}`, async ({ page }) => {
        await applyTheme(page, theme);
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto("/");
        await page.locator(".hm-foot").scrollIntoViewIfNeeded();
        const type = await footerType(page);
        expect(type).toBeTruthy();
        expect(type!.headingSize).toBeGreaterThan(type!.linkSize);
        expect(type!.headingWeight).toBeGreaterThan(type!.linkWeight);
        expect(type!.headingColor).not.toBe(type!.linkColor);
      });
    }
  }

  test("phone footer omits cities and the fee blurb", async ({ page }) => {
    await applyTheme(page, "light");
    await page.setViewportSize(phone);
    await page.goto("/");
    await page.locator(".hm-foot").scrollIntoViewIfNeeded();
    await expect(page.locator(".hm-foot").getByRole("heading", { name: "Cities" })).toBeHidden();
    await expect(page.locator(".hm-foot").getByText("Prices include all fees.")).toBeHidden();
    await expect(page.locator(".hm-foot").getByText(/Pay with mobile money/)).toBeHidden();
    await expect(page.locator(".hm-foot .hm-city-link")).toHaveCount(4);
    await expect(page.locator(".hm-foot").getByRole("heading", { name: "Discover" })).toBeVisible();
  });

  test("desktop footer still shows cities and the fee blurb", async ({ page }) => {
    await applyTheme(page, "light");
    await page.setViewportSize(desktop);
    await page.goto("/");
    await page.locator(".hm-foot").scrollIntoViewIfNeeded();
    await expect(page.locator(".hm-foot").getByRole("heading", { name: "Cities" })).toBeVisible();
    await expect(page.locator(".hm-foot").getByText("Prices include all fees.")).toBeVisible();
    await expect(page.locator(".hm-foot").getByText(/Pay with mobile money/)).toBeVisible();
  });

  for (const width of [320, 390, 430]) {
    test(`phone event page keeps 16px gutters at ${width}px`, async ({ page }) => {
      await applyTheme(page, "light");
      await page.setViewportSize({ width, height: 844 });
      await page.goto(eventPath);
      await expect(page.getByRole("heading", { name: /^More like this/ })).toBeVisible();
      const like = await gutterBox(page, ".ev-like");
      expect(like.left).toBeGreaterThanOrEqual(16);
      expect(like.right).toBeGreaterThanOrEqual(16);
      const report = await gutterBox(page, ".ev-report-slot");
      expect(report.left).toBeGreaterThanOrEqual(16);
      expect(report.right).toBeGreaterThanOrEqual(16);
      const policy = page.getByText(/Picked by city/);
      await expect(policy).toBeVisible();
      const policyBox = await policy.boundingBox();
      expect(policyBox).toBeTruthy();
      expect(policyBox!.x).toBeGreaterThanOrEqual(16);
      expect(width - (policyBox!.x + policyBox!.width)).toBeGreaterThanOrEqual(16);
    });
  }

  for (const from of [
    { path: "/", card: 'a[href^="/e/"]', label: "homepage" },
    { path: "/events", card: 'a[href^="/e/"]', label: "events" },
    { path: "/search?q=Highlife", card: 'a[href^="/e/"]', label: "search" },
    { path: "/", card: '.hm-featured a[href^="/e/"]', label: "featured" },
    { path: "/category/music", card: 'a[href^="/e/"]', label: "category" },
  ]) {
    test(`event opens at the top from ${from.label}`, async ({ page }) => {
      await applyTheme(page, "light");
      await page.setViewportSize(phone);
      await page.goto(from.path);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
      const card = page.locator(from.card).first();
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeVisible();
      await card.click();
      await expect(page).toHaveURL(/\/e\//);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);
    });
  }

  test("tk1 at 1024x600 keeps ticket content clear of the sticky header", async ({ page }) => {
    await applyTheme(page, "light");
    await page.setViewportSize(shortDesktop);
    await page.goto("/preview/g1/tk1");
    await expect(page.locator("[data-buyer-screen='tk1']")).toBeVisible();
    const hits: string[] = [];
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const found = await page.evaluate((at) => {
        const root = document.documentElement;
        const max = root.scrollHeight - window.innerHeight;
        window.scrollTo(0, Math.max(0, max * at));
        const header = document.querySelector("header.hm-nav-wrap");
        if (!header) return ["missing header"];
        const band = header.getBoundingClientRect();
        if (getComputedStyle(header).position === "static" || band.bottom <= 0) return [];
        const foundHits: string[] = [];
        const targets = [
          ...document.querySelectorAll(".tk-bar, .tk-body, .tk-row, .cf-btn-primary, .qr-plate"),
        ];
        for (const node of targets) {
          const box = node.getBoundingClientRect();
          if (box.width === 0 || box.height === 0 || box.bottom <= 0 || box.top >= window.innerHeight) continue;
          const overlaps =
            box.top < band.bottom && box.bottom > band.top && box.left < band.right && box.right > band.left;
          if (overlaps) {
            foundHits.push(
              `${Math.round(at * 100)}% ${node.className} top ${Math.round(box.top)} header ${Math.round(band.bottom)}`,
            );
          }
        }
        return foundHits;
      }, fraction);
      hits.push(...found);
    }
    expect(hits).toEqual([]);
  });

  for (const size of [
    { ...phone, label: "390x844" },
    { ...desktop, label: "1280x800" },
  ]) {
    test(`buttons and inputs meet 44px and 16px ${size.label}`, async ({ page }) => {
      await applyTheme(page, "light");
      await page.setViewportSize({ width: size.width, height: size.height });
      for (const path of ["/", eventPath, "/auth/sign-in", "/organizer"]) {
        await page.goto(path);
        await expectControlMetrics(page, `${path} ${size.label}`);
      }
    });
  }

  test("sign-in drops leftover placeholder copy", async ({ page }) => {
    await applyTheme(page, "light");
    await page.setViewportSize(phone);
    await page.goto("/auth/sign-in");
    await expect(page.getByText("+233 30 000 0000")).toHaveCount(0);
    await expect(page.getByText("PLACEHOLDER")).toHaveCount(0);
  });

  test("event poster has descriptive alt text", async ({ page }) => {
    await applyTheme(page, "light");
    await page.setViewportSize(phone);
    await page.goto(eventPath);
    const poster = page.locator(".ev-poster img");
    await expect(poster).toBeVisible();
    await expect(poster).toHaveAttribute("alt", /Highlife Night/);
  });
});
