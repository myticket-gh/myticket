import { createRequire } from "node:module";
import path from "node:path";
import { build } from "esbuild";
import { expect, test, type Page } from "@playwright/test";

const themes = ["light", "dark"] as const;

async function declineConsent(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
}

test.describe("wave 5c public buyer, focus rings, back-nav and skeletons", () => {
  for (const theme of themes) {
    test(`report textarea and input render one crisp focus ring on the control itself in ${theme}`, async ({ page }) => {
      await declineConsent(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/e/example-highlife");

      const opener = page.getByRole("button", { name: "Report this event" });
      await opener.scrollIntoViewIfNeeded();
      await opener.click();
      const dialog = page.getByRole("dialog", { name: "Report this event" });
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(350);

      for (const selector of ["#report-details", "#report-contact"]) {
        const field = dialog.locator(selector);
        await field.click();
        await expect(field).toBeFocused();
        const metrics = await field.evaluate((node) => {
          const wrapper = node.closest(".sc-field")!;
          const label = wrapper.querySelector(".sc-field-label")!;
          const hasOutline = (el: Element) => {
            const style = getComputedStyle(el);
            return style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
          };
          const nodeStyle = getComputedStyle(node);
          const nodeRect = node.getBoundingClientRect();
          const labelRect = label.getBoundingClientRect();
          return {
            controlOutline: hasOutline(node),
            wrapperOutline: hasOutline(wrapper),
            shadow: nodeStyle.boxShadow,
            outlineOffset: Number.parseFloat(nodeStyle.outlineOffset),
            borderColor: nodeStyle.borderTopColor,
            outlineColor: nodeStyle.outlineColor,
            labelAboveControl: labelRect.bottom <= nodeRect.top,
          };
        });
        expect(metrics.controlOutline).toBe(true);
        expect(metrics.wrapperOutline).toBe(false);
        expect(metrics.shadow).toBe("none");
        expect(metrics.outlineOffset).toBe(0);
        expect(metrics.borderColor).toBe(metrics.outlineColor);
        expect(metrics.labelAboveControl).toBe(true);
      }

      // Report submit area stays intact and visible.
      await expect(dialog.getByRole("button", { name: "Send report" })).toBeVisible();
    });

    test(`mobile ticket-selection sheet has clean horizontal padding in ${theme}`, async ({ page }) => {
      await declineConsent(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/e/example-highlife");

      await page.getByRole("button", { name: "Get tickets" }).first().click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(350);

      const layout = await dialog.evaluate((node) => {
        const vw = window.innerWidth;
        const tiers = node.querySelector(".ev-tier-list")!.getBoundingClientRect();
        const muted = node.querySelector(".sheet-scroll > .ev-muted")!.getBoundingClientRect();
        const input = node.querySelector(".sc-field input")?.getBoundingClientRect() ?? null;
        const submit = node.querySelector(".sheet-action button")?.getBoundingClientRect() ?? null;
        return {
          vw,
          tiersLeft: tiers.left,
          tiersRightInset: vw - tiers.right,
          gapBelowTiers: muted.top - tiers.bottom,
          inputLeft: input?.left ?? null,
          inputRightInset: input ? vw - input.right : null,
          submitLeft: submit?.left ?? null,
          submitRightInset: submit ? vw - submit.right : null,
        };
      });

      expect(layout.tiersLeft).toBeGreaterThanOrEqual(14);
      expect(layout.tiersRightInset).toBeGreaterThanOrEqual(14);
      expect(layout.gapBelowTiers).toBeGreaterThanOrEqual(8);
      if (layout.inputLeft !== null && layout.inputRightInset !== null) {
        expect(layout.inputLeft).toBeGreaterThanOrEqual(14);
        expect(layout.inputRightInset).toBeGreaterThanOrEqual(14);
      }
      if (layout.submitLeft !== null && layout.submitRightInset !== null) {
        expect(layout.submitLeft).toBeGreaterThanOrEqual(14);
        expect(layout.submitRightInset).toBeGreaterThanOrEqual(14);
      }
    });
  }

  test("back navigation from /e/[slug] to / after Explore events restores the homepage", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.getByRole("link", { name: "Explore events" }).click();
    await page.waitForTimeout(200);

    const firstEventLink = page.locator('#weekend a[href^="/e/"], #events a[href^="/e/"], .hm-featured a[href^="/e/"]').first();
    await firstEventLink.scrollIntoViewIfNeeded();
    await firstEventLink.click();

    await expect(page).toHaveURL(/\/e\//);
    await expect(page.locator(".ev-page")).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#hm-hero-heading")).toBeVisible();
    await expect(page.locator(".ev-page")).toHaveCount(0);
  });

  test("homepage stacked card deck excludes past and far-away annual events", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const titles = await page.locator(".hm-hero-deck .hm-hero-card-title").allTextContents();
    expect(titles.length).toBe(6);
    // Detty December Block Party (annual Dec 19) is ~354 days away on Dec 30 and reads like a past event.
    expect(titles).not.toContain("Detty December Block Party");
  });

  test("checkout hold recovers cleanly from a 503 HTML response without spinning forever", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/checkout/hold", (route) =>
      route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "<html><body>Error 1102</body></html>",
      }),
    );

    await page.goto("/e/example-highlife");
    await page.getByRole("button", { name: "Get tickets" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // Pick a paid tier (GH¢) if not already selected, so submitting hits /api/checkout/hold.
    const paidTier = dialog.locator(".ev-tier", { hasText: "GH¢" }).first();
    if (await paidTier.isVisible()) await paidTier.click();
    const continueBtn = dialog.getByRole("button", { name: "Continue" });
    await continueBtn.click();

    await expect(dialog.getByRole("alert")).toContainText("Something went wrong");
    await expect(continueBtn).toBeEnabled();
    await expect(continueBtn).not.toHaveAttribute("aria-busy", "true");
  });
  test("forward navigation opens every page at scrollY === 0 and Back reverses step-by-step", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });

    // Start on homepage and verify top of page.
    await page.goto("/");
    await expect(page.locator("#hm-hero-heading")).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    // Scroll down on homepage, then navigate to /events via "Show all".
    const showAll = page.locator("#weekend a.hm-show-all").first();
    await showAll.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await showAll.click();

    await expect(page).toHaveURL(/\/events$/);
    await expect(page.getByRole("heading", { level: 1, name: "All events" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // Scroll down on /events, then open an event page.
    const eventLink = page.locator('main a[href^="/e/"]').first();
    await eventLink.scrollIntoViewIfNeeded();
    await eventLink.click();

    await expect(page).toHaveURL(/\/e\//);
    await expect(page.locator(".ev-page")).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // In-app Back button on the event poster must return to /events (not dump to /).
    await page.locator(".ev-poster-nav").getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.getByRole("heading", { level: 1, name: "All events" })).toBeVisible();

    // Browser Back from /events must return to /.
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#hm-hero-heading")).toBeVisible();
  });

  test("search page opens at scrollY === 0 and event in-app Back returns to search", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/search?q=Accra");
    await expect(page.getByRole("heading", { level: 1, name: /Results for/ })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    const eventLink = page.locator('main a[href^="/e/"]').first();
    await eventLink.scrollIntoViewIfNeeded();
    await eventLink.click();

    await expect(page).toHaveURL(/\/e\//);
    await expect(page.locator(".ev-page")).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    await page.locator(".ev-poster-nav").getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/search\?q=Accra/);
    await expect(page.getByRole("heading", { level: 1, name: /Results for/ })).toBeVisible();
  });

  test("in-app Back retraces / → event → another event → first event → /", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.locator("#hm-hero-heading")).toBeVisible();

    const first = page.locator('.hm-featured a[href="/e/highlife-sundays-live"]').first();
    await first.scrollIntoViewIfNeeded();
    const firstHref = (await first.getAttribute("href"))!;
    await first.click();
    await expect(page).toHaveURL((url) => url.pathname === firstHref);
    await expect(page.locator(".ev-page:not([aria-busy])")).toBeVisible();

    const related = page.locator('.sc-related a[href^="/e/"]:visible').first();
    await expect(related).toBeVisible();
    const secondHref = (await related.getAttribute("href"))!;
    expect(secondHref).not.toBe(firstHref);
    await related.click();
    await expect(page).toHaveURL((url) => url.pathname === secondHref);
    await expect(page.locator(".ev-page:not([aria-busy])")).toBeVisible();

    const entries = await page.evaluate(() => {
      const state = window.history.state as Record<string, unknown>;
      return { next: state.__NA, session: state.__mtNavSession, step: state.__mtStep };
    });
    expect(entries.next).toBe(true);
    expect(typeof entries.session).toBe("string");
    expect(entries.step).toBe(2);

    const back = page.locator(".ev-poster-nav").getByRole("link", { name: "Back" });
    await back.click();
    await expect(page).toHaveURL((url) => url.pathname === firstHref);
    await expect(page.locator(".ev-page:not([aria-busy])")).toBeVisible();

    await expect.poll(() => page.evaluate(() => window.history.state?.__mtStep)).toBe(1);
    await back.click();
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(page.locator("#hm-hero-heading")).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.history.state?.__mtStep)).toBe(0);
  });

  test("direct open and reload of an event fall back to / without leaving the site", async ({ page, baseURL }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      sessionStorage.setItem("myticket:nav-depth", "5");
    });
    // An external page earlier in the tab must never be the Back target.
    await page.route("https://external.example/", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<a id='go'>Open event</a>" }),
    );
    await page.goto("https://external.example/");
    await page.evaluate((url) => { document.getElementById("go")!.setAttribute("href", url); }, `${baseURL}/e/example-highlife`);
    await page.locator("#go").click();
    await expect(page).toHaveURL(/\/e\/example-highlife$/);
    await expect(page.locator(".ev-page:not([aria-busy])")).toBeVisible();
    await page.reload();
    await expect(page.locator(".ev-page:not([aria-busy])")).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.history.state?.__mtStep)).toBe(0);

    await page.locator(".ev-poster-nav").getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect(page.locator("#hm-hero-heading")).toBeVisible();
  });

  for (const theme of themes) {
    test(`contact and report fields draw one flush focus ring in ${theme}`, async ({ page }) => {
      await declineConsent(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      for (const [path, selectors] of [
        ["/contact", ["#contact-email", "#contact-topic", "#contact-message"]],
        ["/report", ["#report-event", "#report-details", "#report-email"]],
      ] as const) {
        await page.goto(path);
        for (const selector of selectors) {
          const field = page.locator(selector);
          const before = await field.evaluate((node) => getComputedStyle(node).borderTopColor);
          await field.focus();
          await page.keyboard.press("Shift+Tab");
          await page.keyboard.press("Tab");
          await expect(field).toBeFocused();
          const metrics = await field.evaluate((node) => {
            const style = getComputedStyle(node);
            const parent = getComputedStyle(node.parentElement!);
            return {
              outlineStyle: style.outlineStyle,
              outlineWidth: style.outlineWidth,
              outlineOffset: style.outlineOffset,
              shadow: style.boxShadow,
              border: style.borderTopColor,
              parentOutline: parent.outlineStyle,
            };
          });
          expect(metrics.outlineStyle).toBe("solid");
          expect(metrics.outlineWidth).toBe("2px");
          expect(metrics.outlineOffset).toBe("-2px");
          expect(metrics.shadow).toBe("none");
          expect(metrics.border).toBe(before);
          expect(metrics.parentOutline).toBe("none");
        }
      }
    });
  }

  test("public loading screens render visible skeleton cards", async ({ page }) => {
    await declineConsent(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/events");
    await expect(page.getByRole("heading", { level: 1, name: "All events" })).toBeVisible();

    for (const file of ["src/app/(home)/loading.tsx", "src/app/events/loading.tsx", "src/app/search/loading.tsx"]) {
      // Render the actual route loading component, then place it in the app so
      // the deployed stylesheets determine its size.
      const built = await build({
        stdin: {
          contents: [
            'import { createElement } from "react";',
            'import { renderToStaticMarkup } from "react-dom/server";',
            'import Loading from "./' + file.replace(/\.tsx$/, "") + '";',
            "export const html = renderToStaticMarkup(createElement(Loading));",
          ].join("\n"),
          resolveDir: process.cwd(),
          loader: "tsx",
        },
        bundle: true,
        write: false,
        platform: "node",
        format: "cjs",
        jsx: "automatic",
        loader: { ".css": "empty" },
        absWorkingDir: process.cwd(),
      });
      const mod = { exports: {} as { html?: string } };
      new Function("module", "exports", "require", built.outputFiles[0].text)(mod, mod.exports, createRequire(path.join(process.cwd(), "package.json")));
      const html = mod.exports.html ?? "";

      const result = await page.evaluate((markup) => {
        const host = document.createElement("div");
        host.id = "skeleton-test-host";
        host.innerHTML = markup;
        document.body.prepend(host);
        const cards = [...host.querySelectorAll(".br-skel-card")].map((node) => {
          const rect = node.getBoundingClientRect();
          const thumb = node.firstElementChild as HTMLElement | null;
          return {
            height: rect.height,
            width: rect.width,
            thumbWidth: thumb?.getBoundingClientRect().width ?? 0,
            background: thumb ? getComputedStyle(thumb).backgroundColor : "",
          };
        });
        const label = host.querySelector(".br-sr") as HTMLElement | null;
        const labelRect = label?.getBoundingClientRect();
        const value = {
          cards,
          label: label?.textContent ?? "",
          labelWidth: labelRect?.width ?? 0,
        };
        host.remove();
        return value;
      }, html);

      expect(result.cards.length, file).toBe(6);
      for (const card of result.cards) {
        expect(card.height, file).toBeGreaterThan(80);
        expect(card.width, file).toBeGreaterThan(80);
        expect(card.thumbWidth, file).toBeGreaterThan(0);
        expect(card.background, file).not.toBe("rgba(0, 0, 0, 0)");
      }
      expect(result.label, file).toContain("Loading events");
      expect(result.labelWidth, file).toBeLessThanOrEqual(1);
    }
  });
});
