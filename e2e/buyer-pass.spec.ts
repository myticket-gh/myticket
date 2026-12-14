import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { BUYER_PREVIEW_IDS } from "../src/lib/tickets/buyer-preview";

const axeSizes = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1024, height: 600 },
  { width: 1440, height: 900 },
];

const layoutSizes = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 568, height: 320 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 744, height: 1133 },
  { width: 1133, height: 744 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
  { width: 1024, height: 1366 },
  { width: 1366, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

async function rememberConsent(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => {
    localStorage.setItem("myticket_consent", "declined");
    localStorage.setItem("myticket-appearance", value);
    document.documentElement.setAttribute("data-theme", value);
  }, theme);
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test.describe("buyer confirmation and pass", () => {
  test("preview states meet WCAG 2.2 AA in light and dark", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the buyer matrix runs on Chromium");
    test.setTimeout(900_000);
    for (const theme of ["light", "dark"] as const) {
      await rememberConsent(page, theme);
      await page.emulateMedia({ colorScheme: theme });
      for (const size of axeSizes) {
        await page.setViewportSize(size);
        for (const id of BUYER_PREVIEW_IDS) {
          await page.goto(`/preview/g1/${id}`);
          await expect(page.locator("[data-buyer-screen]")).toBeVisible();
          await expectAccessible(page);
        }
      }
    }
  });

  test("in-scope screens do not scroll sideways", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the width matrix runs on Chromium");
    test.setTimeout(900_000);
    await rememberConsent(page, "light");
    for (const size of layoutSizes) {
      await page.setViewportSize(size);
      for (const id of BUYER_PREVIEW_IDS) {
        await page.goto(`/preview/g1/${id}`);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${id} at ${size.width}x${size.height}`).toBeLessThanOrEqual(1);
      }
    }
  });

  test("the live QR stays square on its white plate from 320px", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the QR measure runs on Chromium");
    await rememberConsent(page, "light");
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/preview/g1/s07");
    const plate = page.locator(".qr-plate").first();
    await expect(plate).toBeVisible();
    const look = await plate.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const svg = el.querySelector("svg")?.getBoundingClientRect();
      return {
        background: getComputedStyle(el).backgroundColor,
        plate: Math.abs(box.width - box.height),
        width: svg?.width ?? 0,
        height: svg?.height ?? 0,
      };
    });
    expect(look.background).toBe("rgb(255, 255, 255)");
    expect(look.plate).toBeLessThan(2);
    expect(Math.abs(look.width - look.height)).toBeLessThan(2);
    expect(look.width).toBeGreaterThanOrEqual(120);
  });

  test("reduced motion replaces the countdown ring with the numeric sentence", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "reduced motion runs on Chromium");
    await rememberConsent(page, "light");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/preview/g1/s07");
    await expect(page.getByText(/Refreshes in \d+ s/)).toBeVisible();
    await expect(page.locator(".qr-ring-svg")).toBeHidden();
  });

  test("the ticket switcher announces Ticket 2 of 3 from the keyboard", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the switcher runs on Chromium");
    await rememberConsent(page, "dark");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/g1/mt1?count=3");
    const first = page.getByRole("tab", { name: /Ama Mensah, Ticket 1 of 3/ });
    await first.click();
    await expect(page.getByText("Ticket 1 of 3")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Ticket 2 of 3")).toBeVisible();
    await expect(page.getByRole("tab", { name: /Guest of Ama, Ticket 2 of 3/ })).toBeFocused();
  });

  test("late, refund, duplicate and free previews use their headings", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "heading checks run on Chromium");
    await rememberConsent(page, "light");
    await page.goto("/preview/g1/free");
    await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
    await expect(page.getByText("Free ticket")).toBeVisible();
    await page.goto("/preview/g1/s06L");
    await expect(page.getByRole("heading", { name: "You're in, Ama." })).toBeVisible();
    await expect(page.getByText(/hold ended/)).toBeVisible();
    await page.goto("/preview/g1/s06R");
    await expect(page.getByRole("heading", { name: "Payment came too late" })).toBeVisible();
    await expect(page.getByText("Fees (non-refundable)")).toBeVisible();
    await page.goto("/preview/g1/duplicate");
    await expect(page.getByRole("heading", { name: "Second charge" })).toBeVisible();
    await expect(page.getByText(/full amount, including fees/)).toBeVisible();
    await page.goto("/preview/g1/tk4");
    await expect(page.getByText("Ended", { exact: true })).toBeVisible();
    await page.goto("/preview/g1/tk6");
    await expect(page.getByText("Needs signal once")).toBeVisible();
    await page.goto("/preview/g1/pass-missing");
    await expect(page.getByRole("heading", { name: "We could not find that ticket" })).toBeVisible();
  });
});
