import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { G1_STATES } from "../src/lib/events/preview";
import { HOMEPAGE_SLUGS } from "../src/lib/events/slugs";

const AXE = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

const SIZES = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [568, 320],
  [844, 390],
  [932, 430],
  [744, 1133],
  [1133, 744],
  [768, 1024],
  [1024, 768],
  [820, 1180],
  [1180, 820],
  [1024, 1366],
  [1366, 1024],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];

const SEEDED = [
  ["example-highlife", "Highlife Night"],
  ["example-listening", "Free Listening Session"],
  ["example-ended", "Sales ended"],
  ["example-paused", "Sales paused"],
  ...Object.values(HOMEPAGE_SLUGS)
    .filter((slug) => slug !== "example-highlife" && slug !== "example-listening")
    .map((slug) => [slug, ""]),
] as const;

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

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("event page", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  test("every seeded event renders, and an unknown slug is a 404", async ({ page }) => {
    test.setTimeout(180_000);
    for (const [slug, title] of SEEDED) {
      const response = await page.goto(`/e/${slug}`);
      expect(response?.status(), slug).toBe(200);
      if (title) await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      else await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    const locked = await page.goto("/e/example-private");
    expect(locked?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This event is private");
    const opened = await page.goto("/e/example-private?k=example-private-key");
    expect(opened?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Private listening");
    const missing = await page.goto("/e/not-a-real-event");
    expect(missing?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We cannot find that event");
    await expect(page.getByRole("main").getByRole("link", { name: "Browse events" })).toBeVisible();
  });

  test("every homepage card opens an event page", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.getByRole("button", { name: "Show more" }).click();
    const hrefs = await page.locator("a.hm-card").evaluateAll((nodes) =>
      [...new Set(nodes.map((node) => node.getAttribute("href")).filter((href): href is string => Boolean(href)))],
    );
    expect(hrefs.length).toBe(19);
    for (const href of hrefs) {
      const response = await page.goto(href);
      expect(response?.status(), href).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });

  test("Highlife Night stays buyable through ticket choice and a hold", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-highlife");
    const buy = page.getByRole("button", { name: "Get tickets" });
    await expect(buy).toBeEnabled();
    await buy.click();
    const dialog = page.getByRole("dialog", { name: "Choose tickets" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("radio", { name: /General/ })).toBeEnabled();
    await expect(dialog.getByRole("radio", { name: /Crew of 4/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("No money has been taken so far.")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/is held/)).toBeVisible();
    await expect(buy).toBeEnabled();
  });

  test("a read-only seed keeps Get tickets off", async ({ page }) => {
    await page.goto("/e/detty-december-block-party");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Detty December Block Party");
    await expect(page.getByText("Tickets for this event aren't on sale yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Get tickets" })).toBeDisabled();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`axe preview states ${scheme}`, async ({ page }) => {
      test.setTimeout(600_000);
      await page.emulateMedia({ colorScheme: scheme });
      for (const [id] of G1_STATES) {
        for (const size of AXE) {
          await page.setViewportSize(size);
          const response = await page.goto(`/preview/g1/${id}`);
          if (id === "ev6") expect(response?.status(), id).toBe(404);
          else expect(response?.status(), `${id} ${size.width}`).toBe(200);
          if (id === "s03" || id === "s03-windows" || id === "s03m" || id === "n09" || id === "b8") {
            await expect(page.getByRole("dialog")).toBeVisible();
          }
          await expectAccessible(page);
        }
      }
    });
  }

  test("no horizontal scroll on the event page or ticket sheet", async ({ page }) => {
    test.setTimeout(180_000);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.goto("/e/example-highlife");
      await noHorizontalScroll(page);
      await page.goto("/preview/g1/s03");
      await expect(page.getByRole("dialog")).toBeVisible();
      await noHorizontalScroll(page);
    }
  });

  test("reduced motion shows the sheet in place", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/g1/s03");
    const sheet = page.locator(".sc-sheet");
    await expect(sheet).toBeVisible();
    const duration = await sheet.evaluate((node) => getComputedStyle(node).transitionDuration);
    expect(duration === "0s" || duration === "0ms").toBe(true);
  });

  test("closing the sheet does not leave focus inside a hidden layer", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-highlife");
    await page.getByRole("button", { name: "Get tickets" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    const stuck = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          let bad = false;
          const start = performance.now();
          const tick = () => {
            const active = document.activeElement;
            if (active instanceof Element && active.closest("[aria-hidden='true']")) bad = true;
            if (performance.now() - start < 320) requestAnimationFrame(tick);
            else resolve(bad);
          };
          tick();
        }),
    );
    expect(stuck).toBe(false);
    await expect(page.getByRole("button", { name: "Get tickets" })).toBeFocused();
  });
});
