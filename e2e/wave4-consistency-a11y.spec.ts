import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const themes = ["light", "dark"] as const;

async function declineConsent(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
}

async function openReport(page: Page) {
  await page.goto("/e/example-highlife");
  const opener = page.getByRole("button", { name: "Report this event" });
  await opener.scrollIntoViewIfNeeded();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Report this event" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".sc-choice")).toHaveCount(3);
  await page.waitForTimeout(400);
  return dialog;
}

function channels(value: string) {
  return (value.match(/[\d.]+/g) ?? []).map(Number).slice(0, 3);
}

test.describe("wave 4 consistency and accessibility", () => {
  for (const theme of themes) {
    test(`report sheet options have 8-10px gaps and a cohesive ${theme} selected state`, async ({ page }) => {
      await declineConsent(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      const dialog = await openReport(page);
      const options = await dialog.locator(".sc-choice").evaluateAll((nodes) =>
        nodes.map((node, index) => {
          const box = node.getBoundingClientRect();
          const next = nodes[index + 1]?.getBoundingClientRect();
          const style = getComputedStyle(node);
          const input = node.querySelector("input")!;
          return {
            checked: input.checked,
            height: box.height,
            gap: next ? next.top - box.bottom : null,
            bg: style.backgroundColor,
          };
        }),
      );
      for (const option of options) {
        expect(option.height).toBeGreaterThanOrEqual(48);
        if (option.gap !== null) {
          expect(option.gap).toBeGreaterThanOrEqual(8);
          expect(option.gap).toBeLessThanOrEqual(10.5);
        }
      }
      const selected = options.find((option) => option.checked)!;
      const [r, g, b] = channels(selected.bg);
      if (theme === "dark") {
        // Never a solid white pill.
        expect(Math.min(r, g, b)).toBeLessThan(200);
        // Brand tint: the red channel leads.
        expect(r).toBeGreaterThan(g);
      }
      await expect(dialog.getByRole("button", { name: "Send report" })).toBeVisible();
    });

    test(`report Details textarea shows one focus ring in ${theme}`, async ({ page }) => {
      await declineConsent(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      const dialog = await openReport(page);
      const details = dialog.locator("#report-details");
      await details.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(details).toBeFocused();
      const rings = await details.evaluate((node) => {
        const wrapper = node.closest(".sc-field")!;
        const visible = (el: Element) => {
          const style = getComputedStyle(el);
          return style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
        };
        return { textarea: visible(node), wrapper: visible(wrapper), shadow: getComputedStyle(node).boxShadow };
      });
      expect(rings.textarea).toBe(false);
      expect(rings.wrapper).toBe(true);
      expect(rings.shadow).toBe("none");
    });

    test(`filter sheet selected chips are not a solid white pill in ${theme}`, async ({ page }) => {
      await declineConsent(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/");
      await page.locator("button.hm-filter-btn").first().click();
      const checked = page.locator("#hm-filter-sheet .hm-choice:has(input:checked)").first();
      await expect(checked).toBeVisible();
      if (theme === "dark") {
        const [r, g, b] = channels(await checked.evaluate((node) => getComputedStyle(node).backgroundColor));
        expect(Math.min(r, g, b)).toBeLessThan(200);
      }
    });
  }

  test("find, sign-in and help share the home footer with full city names on desktop", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const path of ["/", "/find", "/auth/sign-in", "/help"]) {
      await page.goto(path);
      const footer = page.locator("footer.hm-foot");
      await expect(footer, path).toHaveCount(1);
      await expect(page.locator("footer.af-foot, footer.si-foot"), path).toHaveCount(0);
      await footer.scrollIntoViewIfNeeded();
      const headings = await footer.locator("h2").evaluateAll((nodes) =>
        nodes.map((node) => `${node.textContent}|${getComputedStyle(node).textTransform}`),
      );
      expect(headings, path).toEqual(["Discover|none", "Cities|none", "Organisers|none", "Help|none", "Legal|none"]);
      const cities = await footer.locator(".hm-foot-cities li span:first-child").evaluateAll((nodes) =>
        nodes.map((node) => ({
          text: node.textContent,
          clipped: node.scrollWidth > node.clientWidth + 1,
          width: node.getBoundingClientRect().width,
        })),
      );
      expect(cities.map((city) => city.text), path).toEqual(["Accra", "Kumasi", "Tema", "Takoradi"]);
      for (const city of cities) {
        expect(city.clipped, `${path} ${city.text}`).toBe(false);
        expect(city.width, `${path} ${city.text}`).toBeGreaterThan(30);
      }
    }
  });

  test("auth and find footers appear only on desktop", async ({ page }) => {
    await declineConsent(page);
    for (const path of ["/find", "/auth/sign-in", "/auth/sign-in/whatsapp"]) {
      await page.setViewportSize({ width: 899, height: 844 });
      await page.goto(path);
      const footer = page.locator(".af-sitefoot");
      await expect(footer, path).toHaveCount(1);
      await expect(footer, path).toBeHidden();
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(footer, path).toBeHidden();
      await page.setViewportSize({ width: 900, height: 844 });
      await expect(footer.locator("footer.hm-foot"), path).toBeVisible();
    }
  });

  test("footer links stay clear of the cookie banner on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const path of ["/", "/find", "/help", "/auth/sign-in"]) {
      await page.goto(path);
      await expect(page.locator(".mt-consent")).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(300);
      const covered = await page.evaluate(() => {
        const c = document.querySelector(".mt-consent")!.getBoundingClientRect();
        return [...document.querySelectorAll("footer a, footer button")]
          .filter((node) => {
            const r = node.getBoundingClientRect();
            return r.width > 0 && r.bottom > c.top && r.top < c.bottom && r.right > c.left && r.left < c.right;
          })
          .map((node) => node.textContent?.trim());
      });
      expect(covered, path).toEqual([]);
      const spacing = await page.evaluate(() => {
        const footer = document.querySelector("footer.hm-foot")!;
        return {
          body: Number.parseFloat(getComputedStyle(document.body).paddingBottom),
          footer: Number.parseFloat(getComputedStyle(footer).paddingBottom),
          reserve: Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--mt-consent-reserve")),
          gap: document.documentElement.scrollHeight - (footer.getBoundingClientRect().bottom + window.scrollY),
        };
      });
      expect(spacing.body, path).toBe(0);
      expect(spacing.reserve, path).toBeGreaterThan(0);
      expect(spacing.footer, path).toBeCloseTo(32 + spacing.reserve, 0);
      expect(spacing.gap, path).toBeLessThanOrEqual(1);
    }
  });

  test("consent spacing is reserved once on Find and Help at every breakpoint", async ({ page }) => {
    const cases = [
      { path: "/", root: ".hm-root", hiddenMax: 0, widths: [1280] },
      { path: "/find", root: ".af-root", hiddenMax: 899, widths: [390, 899, 900, 1280] },
      { path: "/help", root: ".hm-root:has(.pi-page)", hiddenMax: 767, widths: [390, 767, 768, 899, 1280] },
    ];
    for (const item of cases) {
      for (const width of item.widths) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(item.path);
        await expect(page.locator(".mt-consent")).toBeVisible();
        await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--mt-consent-reserve") !== "");
        const label = item.path + " at " + width;
        const hidden = width <= item.hiddenMax;
        const footer = page.locator("footer.hm-foot").first();
        if (hidden) await expect(footer, label).toBeHidden();
        else await expect(footer, label).toBeVisible();
        await expect.poll(async () => page.evaluate(({ root, hidden }) => {
          const reserve = Number.parseFloat(document.documentElement.style.getPropertyValue("--mt-consent-reserve"));
          const node = document.querySelector(root)!;
          const padding = Number.parseFloat(getComputedStyle(node).paddingBottom);
          const footer = document.querySelector("footer.hm-foot")!;
          if (!(reserve > 0)) return false;
          if (hidden) return Math.abs(padding - reserve) <= 1;
          const gap = document.documentElement.scrollHeight - (footer.getBoundingClientRect().bottom + window.scrollY);
          return padding === 0 && gap <= 1;
        }, { root: item.root, hidden }), { message: label }).toBe(true);
      }
    }
  });

  test("mobile auth and find actions stay clear of the cookie banner", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [path, name] of [
      ["/find", "Send code"],
      ["/auth/sign-in", "More options"],
      ["/auth/sign-in/whatsapp", "Help centre"],
    ]) {
      await page.goto(path);
      const banner = page.locator(".mt-consent");
      await expect(banner).toBeVisible();
      await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--mt-consent-reserve") !== "");
      const action = page.locator("#content").locator("a, button").filter({ hasText: name }).filter({ visible: true });
      await expect(action, path).toBeVisible();
      await action.evaluate((node) => node.scrollIntoView({ block: "nearest" }));
      await expect.poll(async () => {
        const [a, b] = await Promise.all([action.boundingBox(), banner.boundingBox()]);
        return a && b ? a.y + a.height - b.y : 1;
      }, { message: path }).toBeLessThanOrEqual(0);
      const padding = await page.evaluate(() => {
        const root = document.querySelector(".af-root, .si-root")!;
        const main = root.querySelector("main")!;
        return {
          body: Number.parseFloat(getComputedStyle(document.body).paddingBottom),
          total: Number.parseFloat(getComputedStyle(root).paddingBottom) +
            (root.querySelector(".af-signin-card") ? Number.parseFloat(getComputedStyle(main).paddingBottom) : 0),
          reserve: Number.parseFloat(document.documentElement.style.getPropertyValue("--mt-consent-reserve")),
        };
      });
      expect(padding.body, path).toBe(0);
      expect(padding.total, path).toBeCloseTo(padding.reserve, 0);
    }
  });

  test("city sheet options are not covered by the cookie banner on phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.locator(".mt-consent")).toBeAttached();
    await page.locator("button.hm-city-btn").first().click();
    await expect(page.locator("#hm-city-sheet")).toBeVisible();
    await page.waitForTimeout(400);
    const hit = await page.locator("#hm-city-sheet .hm-choice").last().evaluate((node) => {
      const r = node.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(el && node.contains(el));
    });
    expect(hit).toBe(true);
  });

  test("help and passkey expose an h1 and the find phone h1 is larger than 17px", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/help");
    await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
    await page.goto("/auth/passkey");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toBeVisible();
    await page.goto("/find");
    const size = await page
      .locator(".af-phonebar h1")
      .evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
    expect(size).toBeGreaterThanOrEqual(22);
  });

  test("header search and password eye are at least 44px", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const search = await page.locator("#hm-search").boundingBox();
    expect(search!.height).toBeGreaterThanOrEqual(44);
    await page.goto("/auth/sign-in/more");
    const eye = page.locator(".af-eye");
    await expect(eye).toBeVisible();
    const box = await eye.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  for (const theme of themes) {
    test(`dark page backgrounds use #151515 and key pages have no axe violations in ${theme}`, async ({ page }) => {
      await declineConsent(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      for (const path of ["/", "/events", "/find", "/help", "/auth/sign-in", "/auth/passkey"]) {
        await page.goto(path);
        if (theme === "dark") {
          const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          expect(bg, path).toBe("rgb(21, 21, 21)");
        }
        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          axe.violations.map((v) => `${path} ${v.id}`),
          path,
        ).toEqual([]);
      }
    });
  }

  for (const theme of themes) {
    test(`homepage hero is a solid page background with a larger bold headline in ${theme}`, async ({ page }) => {
      await declineConsent(page);
      await page.emulateMedia({ colorScheme: theme });
      for (const size of [
        { width: 320, height: 700 },
        { width: 390, height: 844 },
        { width: 1280, height: 800 },
      ]) {
        await page.setViewportSize(size);
        await page.goto("/");
        const hero = page.locator(".hm-root.hm-home .hm-hero");
        await expect(hero).toBeVisible();
        const style = await hero.evaluate((node) => {
          const cs = getComputedStyle(node);
          const grain = node.querySelector(".hm-hero-grain");
          const heading = node.querySelector("h1.hm-hero-h");
          const nav = document.querySelector(".hm-root.hm-home .hm-nav-wrap");
          const hcs = heading ? getComputedStyle(heading) : null;
          return {
            image: cs.backgroundImage,
            bg: cs.backgroundColor,
            grain: grain ? getComputedStyle(grain).display : "missing",
            fontSize: hcs ? Number.parseFloat(hcs.fontSize) : 0,
            weight: hcs ? Number.parseInt(hcs.fontWeight, 10) : 0,
            gap: heading && nav ? heading.getBoundingClientRect().top - nav.getBoundingClientRect().bottom : 0,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        expect(style.image, `${size.width} hero background image`).toBe("none");
        expect(style.grain, `${size.width} hero grain`).toBe("none");
        expect(style.weight, `${size.width} headline weight`).toBeGreaterThanOrEqual(700);
        expect(style.fontSize, `${size.width} headline size`).toBeGreaterThanOrEqual(size.width >= 768 ? 52 : 36);
        expect(style.gap, `${size.width} nav to headline`).toBeGreaterThanOrEqual(size.width >= 768 ? 64 : 40);
        expect(style.overflow, `${size.width} horizontal overflow`).toBeLessThanOrEqual(1);
        if (theme === "dark") expect(style.bg, `${size.width} dark hero`).toBe("rgb(21, 21, 21)");
      }
    });
  }
});
