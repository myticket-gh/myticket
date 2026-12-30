import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { G1_STATES } from "../src/lib/events/preview";
import { HOMEPAGE_SLUGS } from "../src/lib/events/slugs";
import { expectPreviewReady } from "./preview-ready";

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
  [1024, 600],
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
  ["example-ended", "Tech Meetup Accra: Building for Mobile Money"],
  ["example-paused", "Street Art Walk"],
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

async function coveredByBar(page: Page): Promise<{ bad: boolean; name: string; key: string }> {
  return page.evaluate(
    () =>
      new Promise<{ bad: boolean; name: string; key: string }>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const active = document.activeElement;
            const bar = document.querySelector(".ev-card-action");
            if (!(active instanceof HTMLElement) || !(bar instanceof HTMLElement) || active === document.body) {
              resolve({ bad: false, name: "none", key: "" });
              return;
            }
            if (!active.dataset.focusId) active.dataset.focusId = String(Math.random());
            if (bar.contains(active)) {
              resolve({ bad: false, name: "bar", key: active.dataset.focusId });
              return;
            }
            const item = active.getBoundingClientRect();
            const cover = bar.getBoundingClientRect();
            const overlaps =
              item.height > 0 &&
              item.bottom > cover.top + 1 &&
              item.top < cover.bottom - 1 &&
              item.right > cover.left &&
              item.left < cover.right;
            const label = (active.getAttribute("aria-label") || active.textContent || active.tagName).replace(/\s+/g, " ").trim().slice(0, 40);
            const name = overlaps
              ? `${label} y ${Math.round(item.top)}-${Math.round(item.bottom)} bar ${Math.round(cover.top)}-${Math.round(cover.bottom)}`
              : label;
            resolve({ bad: overlaps, name, key: active.dataset.focusId });
          });
        });
      }),
  );
}

async function flushFocusScroll(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))),
  );
}

async function placeBrowseLink(page: Page, gapAboveCover: number) {
  const placed = await page.evaluate((gap) => {
    const target = [...document.querySelectorAll("a")].find(
      (node) => node instanceof HTMLElement && node.textContent?.trim() === "Browse events",
    );
    const bar = document.querySelector(".ev-card-action");
    const banner = document.querySelector(".mt-consent");
    if (!(target instanceof HTMLElement) || !(bar instanceof HTMLElement)) return false;
    let top = bar.getBoundingClientRect().top;
    if (banner instanceof HTMLElement && banner.getClientRects().length > 0) {
      top = Math.min(top, banner.getBoundingClientRect().top);
    }
    const delta = target.getBoundingClientRect().bottom - (top - gap);
    window.scrollBy(0, delta);
    const focusable = [...document.querySelectorAll<HTMLElement>("a, button")].filter(
      (node) => !node.hasAttribute("disabled") && node.getClientRects().length > 0 && !node.closest("[role='dialog']"),
    );
    const index = focusable.indexOf(target);
    focusable[Math.max(0, index - 1)]?.focus({ preventScroll: true });
    return true;
  }, gapAboveCover);
  expect(placed).toBe(true);
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("event page", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
    await page.route("https://www.google.com/maps/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Map</title>" }),
    );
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
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.length).toBeLessThanOrEqual(19);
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
    const pay = page.getByRole("button", { name: /^Pay GH¢/ });
    await expect(pay).toBeVisible();
    const payPaint = await pay.evaluate((node) => {
      const style = getComputedStyle(node);
      return { background: style.backgroundColor, padding: style.paddingLeft, weight: style.fontWeight };
    });
    expect(payPaint.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(payPaint.background).not.toBe("transparent");
    expect(payPaint.background).toBe("rgb(17, 17, 17)");
    expect(payPaint.padding).toBe("16px");
    expect(payPaint.weight).toBe("700");
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/1 ticket held for/)).toBeVisible();
    await expect(buy).toBeEnabled();
  });

  test("desktop keeps one tier selected and sends that tier to checkout", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/e/example-highlife");
    await page.getByRole("button", { name: "Add one General" }).click();
    await expect(page.getByRole("button", { name: "Remove one General" })).toBeVisible();
    await page.getByRole("button", { name: "Add one Regular" }).click();
    await expect(page.getByRole("button", { name: "Add one General" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove one Regular" })).toBeVisible();
    await expect(page.locator(".ev-step")).toHaveCount(1);
    await expect(page.locator(".ev-step")).toContainText("1");
    await expect(page.locator(".ev-tier-live")).toHaveText("Regular selected, quantity 1.");
    const regular = (await page.locator(".ev-desk-tier", { hasText: "Regular" }).locator(".sc-money").innerText()).replace(/\s+/g, " ");
    const total = (await page.locator(".ev-bar-desk .ev-price").innerText()).replace(/\s+/g, " ");
    expect(total).toBe(regular);
    await page.getByRole("button", { name: "Continue" }).click();
    const dialog = page.getByRole("dialog", { name: "Choose tickets" });
    await expect(dialog.getByRole("radio", { name: /Regular/ })).toBeChecked();
    await expect(dialog.getByRole("group", { name: "Tickets", exact: true })).toContainText("1");
  });

  test("a control 0, 1 or 2px clear of the bar does not scroll, and a covered one ends clear", async ({ page }) => {
    test.setTimeout(180_000);
    const sizes = [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 1024, height: 600 },
    ];
    for (const consent of ["dismissed", "shown"] as const) {
      if (consent === "shown") await page.addInitScript(() => localStorage.removeItem("myticket_consent"));
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.goto("/e/example-highlife");
        const banner = page.getByRole("dialog", { name: "Privacy choices" });
        if (consent === "shown") await expect(banner).toBeVisible();
        else await expect(banner).toHaveCount(0);
        const link = page.getByRole("link", { name: "Browse events" });
        await expect(link).toBeVisible();
        await flushFocusScroll(page);
        const where = `${consent} ${size.width}x${size.height}`;

        for (const gap of [0, 1, 2]) {
          await placeBrowseLink(page, gap);
          await flushFocusScroll(page);
          const before = await page.evaluate(() => window.scrollY);
          await page.keyboard.press("Tab");
          await flushFocusScroll(page);
          const after = await page.evaluate(() => window.scrollY);
          await expect(link).toBeFocused();
          expect(Math.abs(after - before), `${where} gap ${gap}`).toBeLessThanOrEqual(1);
        }

        await placeBrowseLink(page, 2);
        await flushFocusScroll(page);
        await page.evaluate(() => {
          const target = [...document.querySelectorAll("a")].find(
            (node) => node instanceof HTMLElement && node.textContent?.trim() === "Browse events",
          );
          const bar = document.querySelector(".ev-card-action");
          const consentBanner = document.querySelector(".mt-consent");
          if (!(target instanceof HTMLElement) || !(bar instanceof HTMLElement)) return;
          let top = bar.getBoundingClientRect().top;
          if (consentBanner instanceof HTMLElement && consentBanner.getClientRects().length > 0) {
            top = Math.min(top, consentBanner.getBoundingClientRect().top);
          }
          window.scrollBy(0, target.getBoundingClientRect().bottom - (top + 24));
        });
        await page.keyboard.press("Tab");
        await flushFocusScroll(page);
        await expect(link).toBeFocused();
        const covered = await page.evaluate(() => {
          const active = document.activeElement;
          const bar = document.querySelector(".ev-card-action");
          const consentBanner = document.querySelector(".mt-consent");
          if (!(active instanceof HTMLElement) || !(bar instanceof HTMLElement)) return { clear: false, bottom: 0, top: 0 };
          let top = bar.getBoundingClientRect().top;
          if (consentBanner instanceof HTMLElement && consentBanner.getClientRects().length > 0) {
            top = Math.min(top, consentBanner.getBoundingClientRect().top);
          }
          const bottom = active.getBoundingClientRect().bottom;
          return { clear: bottom <= top + 1, bottom, top };
        });
        expect(covered.clear, `${where} bottom ${covered.bottom} cover ${covered.top}`).toBe(true);
      }
    }
  });

  test("a paused event at 1440 has the paused card and no ticket card", async ({ page }) => {
    const hiddenOnPaused = [
      page.getByRole("heading", { name: "About this event" }),
      page.getByRole("heading", { name: "Location" }),
      page.getByRole("heading", { name: /^More from / }),
      page.getByRole("heading", { name: /^More like this/ }),
      page.getByRole("button", { name: "Report this event" }),
    ];

    for (const width of [390, 1024, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto("/e/example-paused");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Street Art Walk");
      for (const locator of hiddenOnPaused) await expect(locator).toHaveCount(0);
      if (width === 390 || width === 1440) {
        await expect(page.locator("p.ev-notice")).toHaveCSS("margin-top", "12px");
      }
      if (width === 1440) {
        await expect(page.locator(".ev-card-body")).toBeHidden();
        await expect(page.locator(".ev-bar-desk")).toContainText("Sales are paused");
        await expect(page.locator(".ev-bar-desk")).toContainText("Join the waitlist to hear first");
        await expect(page.getByRole("button", { name: "Sales paused" })).toBeDisabled();
        await expect(page.getByText("Hosted by")).toBeHidden();
        await expect(page.getByRole("link", { name: "Get tickets on WhatsApp" })).toHaveCount(0);
      }

      await page.goto("/e/example-highlife");
      await expect(page.getByRole("heading", { name: "About this event" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Location" })).toBeVisible();
      await expect(page.getByRole("heading", { name: /^More from / })).toBeVisible();
      await expect(page.getByRole("heading", { name: /^More like this/ })).toBeVisible();
      await expect(page.getByRole("button", { name: "Report this event" })).toBeVisible();
    }
  });

  test("a read-only seed keeps Get tickets off", async ({ page }) => {
    await page.goto("/e/detty-december-block-party");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Detty December Block Party");
    await expect(page.getByText("Sample listing. Tickets are not on sale.")).toBeVisible();
    await expect(page.locator("[data-sample-fallback='displayOnly']").first()).toBeVisible();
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
          if (id === "ev6") {
            expect(response?.status(), id).toBe(404);
            await expectPreviewReady(page, page.locator("html#__next_error__"), `${id} ${size.width}`, 404, "detached");
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
            await expect(page).toHaveTitle(/\S/);
          } else expect(response?.status(), `${id} ${size.width}`).toBe(200);
          if (id === "s03" || id === "s03-windows" || id === "s03m" || id === "n09" || id === "b8") {
            await expectPreviewReady(page, page.getByRole("dialog"), `${id} ${size.width}`, 200);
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
    expect(duration === "0.12s" || duration.startsWith("0.12s")).toBe(true);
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

  test("Highlife Night shows more from its organiser", async ({ page }) => {
    await page.goto("/e/example-highlife");
    const row = page.getByRole("region", { name: "More from Accra Collective" });
    await expect(row.getByRole("heading", { name: "More from Accra Collective" })).toBeVisible();
    await expect(row.getByRole("link", { name: /Free Listening Session/ })).toBeVisible();
  });

  for (const consent of ["dismissed", "shown"] as const) {
    for (const scheme of ["light", "dark"] as const) {
      for (const size of [
        { width: 390, height: 844 },
        { width: 320, height: 568 },
        { width: 844, height: 390 },
        { width: 1024, height: 600 },
        { width: 568, height: 320 },
      ]) {
        test(`focused controls stay above the ticket bar at ${size.width}x${size.height} ${scheme} consent ${consent}`, async ({ page }) => {
          test.setTimeout(60_000);
          if (consent === "shown") {
            await page.addInitScript(() => localStorage.removeItem("myticket_consent"));
          }
          await page.emulateMedia({ colorScheme: scheme });
          await page.setViewportSize(size);
          await page.goto("/e/example-highlife");
          const buy = page.getByRole("button", { name: "Get tickets" });
          await expect(buy).toBeVisible();
          if (consent === "shown") await expect(page.getByRole("dialog", { name: "Privacy choices" })).toBeVisible();
          const failures: string[] = [];
          const seen = new Set<string>();
          for (let step = 0; step < 120; step += 1) {
            await page.keyboard.press("Tab");
            const hit = await coveredByBar(page);
            if (!hit.key) continue;
            if (seen.has(hit.key)) break;
            seen.add(hit.key);
            if (hit.bad) failures.push(hit.name);
          }
          const cards = page.locator(".sc-related a:visible");
          expect(await cards.count()).toBeGreaterThan(0);
          for (let index = 0; index < (await cards.count()); index += 1) {
            await cards.nth(index).focus();
            const hit = await coveredByBar(page);
            if (hit.bad) failures.push(`related ${hit.name}`);
          }
          expect(failures, failures.join(", ")).toEqual([]);
        });
      }
    }
  }

  test("the poster stays in one column under 768 and at 1024x768", async ({ page }) => {
    for (const size of [
      { width: 320, height: 568 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/e/example-highlife");
      const columns = await page.locator(".ev-intro").evaluate((node) => getComputedStyle(node).gridTemplateColumns);
      expect(columns.trim().split(/\s+/), `${size.width}x${size.height}`).toHaveLength(1);
    }
  });

  test("Get tickets stays reachable on a short landscape window", async ({ page }) => {
    for (const size of [
      { width: 844, height: 390 },
      { width: 1024, height: 600 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/e/example-highlife");
      const buy = page.getByRole("button", { name: "Get tickets" });
      await buy.scrollIntoViewIfNeeded();
      const box = await buy.boundingBox();
      expect(box, `${size.width}x${size.height}`).toBeTruthy();
      expect(box!.y, `${size.width}x${size.height}`).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, `${size.width}x${size.height}`).toBeLessThanOrEqual(size.height + 1);
    }
  });

  test("the missing-event preview stays a 404 and out of search", async ({ page }) => {
    const response = await page.goto("/preview/g1/ev6");
    expect(response?.status()).toBe(404);
    const robots = await page.locator('meta[name="robots"]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("content") ?? "").join(" | "),
    );
    expect(robots).toContain("noindex");
    expect(robots).toContain("nofollow");
  });

  test("raised text spacing does not scroll the food event sideways", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/e/accra-food-and-wine-festival");
    await page.addStyleTag({
      content: `
        html { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
        p { margin-bottom: 2em !important; }
      `,
    });
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      const extra = root.scrollWidth - root.clientWidth;
      const wide: string[] = [];
      for (const node of document.querySelectorAll<HTMLElement>("body *")) {
        const box = node.getBoundingClientRect();
        if (box.width > root.clientWidth + 1 || box.right > root.clientWidth + 1) {
          wide.push(`${node.tagName}.${node.className}`.slice(0, 80));
          if (wide.length > 8) break;
        }
      }
      return { extra, wide };
    });
    expect(overflow.extra, overflow.wide.join(" | ")).toBeLessThanOrEqual(1);
  });
});
