import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

type Size = { width: number; height: number; label: string; kind: "phone" | "tablet" | "desktop" };

const phones: Size[] = [
  { width: 320, height: 568, label: "320x568", kind: "phone" },
  { width: 375, height: 667, label: "375x667", kind: "phone" },
  { width: 390, height: 844, label: "390x844", kind: "phone" },
  { width: 430, height: 932, label: "430x932", kind: "phone" },
  { width: 568, height: 320, label: "phone-landscape-568", kind: "phone" },
  { width: 844, height: 390, label: "phone-landscape-844", kind: "phone" },
  { width: 932, height: 430, label: "phone-landscape-932", kind: "phone" },
];

const tablets: Size[] = [
  { width: 744, height: 1133, label: "ipad-744", kind: "phone" },
  { width: 1133, height: 744, label: "ipad-744-landscape", kind: "tablet" },
  { width: 768, height: 1024, label: "ipad-768", kind: "tablet" },
  { width: 1024, height: 768, label: "ipad-768-landscape", kind: "desktop" },
  { width: 820, height: 1180, label: "ipad-820", kind: "tablet" },
  { width: 1180, height: 820, label: "ipad-820-landscape", kind: "desktop" },
  { width: 1024, height: 1366, label: "ipad-1024", kind: "desktop" },
  { width: 1366, height: 1024, label: "ipad-1366-landscape", kind: "desktop" },
];

const desktops: Size[] = [
  { width: 1280, height: 800, label: "1280", kind: "desktop" },
  { width: 1440, height: 900, label: "1440", kind: "desktop" },
  { width: 1920, height: 1080, label: "1920", kind: "desktop" },
  { width: 2560, height: 1440, label: "2560", kind: "desktop" },
];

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

async function expectLayout(page: Page, size: Size) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, size.label).toBeLessThanOrEqual(1);
  const columnBox = page.locator("main.screen, main.hb-page").first();
  const column = await columnBox.evaluate((el) => el.getBoundingClientRect().width);
  if (size.width < 768) expect(column, size.label).toBeGreaterThan(size.width - 8);
  if (size.width >= 768 && size.width < 1024) expect(column, size.label).toBeLessThanOrEqual(720);
  if (size.width >= 1024) {
    const organiser = await columnBox.evaluate((el) => el.classList.contains("organiser") || el.classList.contains("hb-page"));
    expect(column, size.label).toBeLessThanOrEqual(organiser ? 1200 : 960);
  }
  const heading = page.getByRole("heading", { level: 1 });
  let title = await heading.boundingBox();
  // On a short window the title can start below the fold and must still scroll into view.
  if (title && (title.y < 0 || title.y >= size.height)) {
    await heading.scrollIntoViewIfNeeded();
    title = await heading.boundingBox();
  }
  expect(title && title.y >= 0 && title.y < size.height, `${size.label} title`).toBeTruthy();
}

export function registerLayoutTests(part: 0 | 1) {
  test.describe("size matrix", () => {
    test.beforeEach(async ({ page }) => {
      await rememberConsent(page);
    });

    for (const scheme of ["light", "dark"] as const) {
      for (const [index, size] of [...phones, ...tablets].entries()) {
        if (index % 2 !== part) continue;
        test(`phones and iPads ${scheme} ${size.label}`, async ({ page, browserName }) => {
          test.setTimeout(90_000);
          test.skip(browserName !== "webkit", "phones and iPads run on WebKit");
          await page.emulateMedia({ colorScheme: scheme });
          await page.setViewportSize({ width: size.width, height: size.height });
          await page.goto("/e/example-highlife");
          await expect(page.getByRole("heading", { name: "Highlife Night" })).toBeVisible();
          await expect(page.getByLabel("Loading event")).toHaveCount(0);
          await expect(page.locator("footer.hm-foot")).toHaveCount(1);
          await expect(page.getByText(/\d{1,2}(?::\d{2})?\s*(?:AM|PM)/).locator("visible=true").first()).toBeVisible();
          await expect(page.getByText(/GH¢\s*109\.64/).locator("visible=true").first()).toBeVisible();
          const footer = page.locator("footer.hm-foot");
          if (size.width <= 640) {
            await expect(footer.getByRole("heading", { name: "Cities" })).toBeHidden();
            await expect(footer.locator(".hm-fees")).toBeHidden();
            await expect(footer.locator(".hm-pay")).toBeHidden();
          } else {
            await expect(footer.getByRole("heading", { name: "Cities" })).toBeVisible();
            await expect(footer.locator(".hm-fees")).toBeVisible();
            await expect(footer.locator(".hm-pay")).toBeVisible();
          }
          const whatsapp = page.getByRole("link", { name: "Get tickets on WhatsApp" });
          if (size.width < 1280) await expect(whatsapp).toBeVisible();
          else await expect(whatsapp).toBeHidden();
          const poster = await page.locator(".poster").boundingBox();
          expect(poster, size.label).toBeTruthy();
          if (size.width <= 360 && size.height <= 640) {
            expect(poster!.height, size.label).toBeGreaterThanOrEqual(160);
            expect(poster!.height, size.label).toBeLessThanOrEqual(240);
            const title = await page.locator(".ev-page h1").boundingBox();
            const bar = await page.locator(".ev-card-action").boundingBox();
            expect(title, size.label).toBeTruthy();
            expect(bar, size.label).toBeTruthy();
            expect(title!.y, size.label).toBeGreaterThanOrEqual(0);
            expect(title!.y + title!.height, size.label).toBeLessThanOrEqual(bar!.y);
          } else if (size.width < 1280) {
            expect(poster!.height, size.label).toBeGreaterThan(270);
            expect(poster!.height, size.label).toBeLessThan(330);
          } else {
            expect(poster!.width, size.label).toBeGreaterThan(320);
            expect(poster!.width, size.label).toBeLessThan(360);
            expect(Math.abs(poster!.width - poster!.height), size.label).toBeLessThan(2);
          }
          await expectLayout(page, size);
          await expectAccessible(page);
        });
      }

      if (part === 1) {
        test(`phones and iPads ${scheme} narrow and landscape ticket sheet`, async ({ page, browserName }) => {
          test.setTimeout(90_000);
          test.skip(browserName !== "webkit", "phones and iPads run on WebKit");
          await page.emulateMedia({ colorScheme: scheme });
          await page.setViewportSize({ width: 320, height: 568 });
          await page.goto("/e/example-highlife");
          await expect(page.getByRole("link", { name: "Skip to content" })).toBeAttached();
          const titleSplit = await page.getByRole("heading", { level: 1 }).evaluate((el) => {
            const node = el.firstChild;
            if (!node || node.nodeType !== Node.TEXT_NODE) return false;
            const words = (node.textContent ?? "").trim().split(/\s+/);
            return words.some((word) => {
              const start = node.textContent?.indexOf(word) ?? -1;
              if (start < 0 || word.length < 2) return false;
              const range = document.createRange();
              range.setStart(node, start);
              range.setEnd(node, start + word.length);
              return range.getClientRects().length > 1;
            });
          });
          expect(titleSplit, "320 title").toBe(false);
          await page.getByRole("button", { name: "Get tickets" }).click();
          await expect(page.getByRole("button", { name: "Continue" })).toBeInViewport();
          const close = await page.getByRole("dialog").getByRole("button", { name: "Close" }).boundingBox();
          const dialog = await page.getByRole("dialog").boundingBox();
          expect(close && dialog && close.width < dialog.width / 2, "close sizes to its label").toBeTruthy();
          const sheetTitleSplit = await page.getByRole("dialog").getByRole("heading").evaluate((el) => {
            const node = el.firstChild;
            if (!node || node.nodeType !== Node.TEXT_NODE) return false;
            const words = (node.textContent ?? "").trim().split(/\s+/);
            return words.some((word) => {
              const start = node.textContent?.indexOf(word) ?? -1;
              if (start < 0 || word.length < 2) return false;
              const range = document.createRange();
              range.setStart(node, start);
              range.setEnd(node, start + word.length);
              return range.getClientRects().length > 1;
            });
          });
          expect(sheetTitleSplit, "sheet title").toBe(false);
          await expect(page.getByRole("radio", { name: /General/ })).toBeVisible();
          const covered = await page.evaluate(() => {
            const button = document.querySelector("button.sheet-sticky, .sheet-action .btn-primary");
            const radio = document.querySelector('input[type="radio"]');
            if (!(button instanceof HTMLElement) || !(radio instanceof HTMLElement)) return true;
            const action = button.getBoundingClientRect();
            const choice = radio.getBoundingClientRect();
            return choice.bottom > action.top + 1 && choice.top < action.bottom;
          });
          expect(covered, "Continue covers a ticket").toBe(false);
          await page.setViewportSize({ width: 568, height: 320 });
          const landscapeSplit = await page.getByRole("dialog").getByRole("heading").evaluate((el) => {
            const node = el.firstChild;
            if (!node || node.nodeType !== Node.TEXT_NODE) return false;
            const words = (node.textContent ?? "").trim().split(/\s+/);
            return words.some((word) => {
              const start = node.textContent?.indexOf(word) ?? -1;
              if (start < 0 || word.length < 2) return false;
              const range = document.createRange();
              range.setStart(node, start);
              range.setEnd(node, start + word.length);
              return range.getClientRects().length > 1;
            });
          });
          expect(landscapeSplit, "landscape title").toBe(false);
          await expect(page.getByRole("button", { name: "Continue" })).toBeInViewport();
          const rowUnderBar = await page.evaluate(() => {
            const button = document.querySelector(".sheet-action .btn-primary");
            const scroll = document.querySelector(".sheet-scroll");
            const radios = [...document.querySelectorAll(".sheet input[type='radio']")];
            if (!(button instanceof HTMLElement) || !(scroll instanceof HTMLElement) || radios.length < 2) return "missing";
            const bar = button.getBoundingClientRect();
            const view = scroll.getBoundingClientRect();
            const second = radios[1].closest("label")?.getBoundingClientRect();
            if (!second || second.height === 0) return "missing";
            const secondCutOff = second.top < view.top - 1 || second.bottom > view.bottom + 1;
            const covered = radios.some((radio) => {
              const row = radio.closest("label")?.getBoundingClientRect();
              if (!row || row.height === 0) return false;
              const top = Math.max(row.top, view.top);
              const bottom = Math.min(row.bottom, view.bottom);
              if (bottom - top <= 1) return false;
              return top < bar.bottom - 1 && bottom > bar.top + 1;
            });
            return secondCutOff || covered ? "hidden" : "clear";
          });
          expect(rowUnderBar, "landscape ticket row under Continue").toBe("clear");
        });
      }

      if (part === 0) {
        test(`desktops ${scheme}`, async ({ page, browserName }) => {
          test.setTimeout(180_000);
          test.skip(browserName !== "chromium", "desktops run on Chromium");
          await page.emulateMedia({ colorScheme: scheme });
          for (const size of desktops) {
            await page.setViewportSize({ width: size.width, height: size.height });
            await page.goto("/e/example-highlife");
            await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
            await expect(page.getByLabel("Loading event")).toHaveCount(0);
            await expect(page.locator("footer.hm-foot")).toHaveCount(1);
            await expect(page.getByRole("button", { name: "Get tickets" })).toBeHidden();
            await expect(page.getByRole("link", { name: "Get tickets on WhatsApp" })).toBeHidden();
            await expect(page.locator("footer.hm-foot").getByRole("heading", { name: "Cities" })).toBeVisible();
            await expect(page.locator("footer.hm-foot .hm-fees")).toBeVisible();
            await expect(page.locator("footer.hm-foot .hm-pay")).toBeVisible();
            await expectLayout(page, size);
            await expectAccessible(page);
            const card = await page.locator(".ev-card").boundingBox();
            expect(card && card.width >= 520 && card.width <= 640, `${size.label} registration card`).toBeTruthy();
            await page.goto("/organizer/events/e-highlife");
            await expect(page.getByRole("heading", { name: "Manage event" })).toBeVisible();
            await expect(page.getByRole("heading", { name: "Highlife Night" })).toBeVisible();
            await expect(page.getByLabel("Use limit")).toBeVisible();
            await expect(page.getByLabel("Expires")).toBeVisible();
            await expect(page.getByRole("button", { name: "Buy 50 tickets" })).toBeVisible();
            const panel = await page.locator(".side-panel").boundingBox();
            expect(panel && panel.width >= 300, size.label).toBeTruthy();
            await expectLayout(page, size);
            await expectAccessible(page);
          }
        });
      }
    }
  });
}
