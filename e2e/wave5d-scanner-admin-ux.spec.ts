import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const widths = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function scrollY(page: Page) {
  return page.evaluate(() => window.scrollY);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
});

test.describe("wave 5d scanner, account and admin UX", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`scanner screens offer Back, Home and Organizer exits (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of widths) {
        await page.setViewportSize(size);
        for (const route of ["/gate/example", "/gate/wave5d-unknown-door-token"]) {
          await page.goto(route);
          const nav = page.getByRole("navigation", { name: "Leave the scanner" });
          await expect(nav).toBeVisible();
          const back = nav.getByRole("button", { name: "Back" });
          const home = nav.getByRole("link", { name: "Home" });
          const organizer = nav.getByRole("link", { name: "Organizer" });
          await expect(home).toHaveAttribute("href", "/");
          await expect(organizer).toHaveAttribute("href", "/organizer");
          for (const control of [back, home, organizer]) {
            await expect(control).toBeVisible();
            const box = await control.boundingBox();
            expect(box && box.height >= 44 && box.width >= 44, `${route} ${size.width}`).toBeTruthy();
          }
          expect(await overflow(page), `${route} ${size.width}`).toBeLessThanOrEqual(1);
          expect(await scrollY(page), `${route} opens at top`).toBe(0);
        }
      }
      await page.goto("/gate/example");
      await axe(page);
      await page.getByRole("navigation", { name: "Leave the scanner" }).getByRole("link", { name: "Home" }).click();
      await expect(page).toHaveURL(/\/$/);
    });
  }

  test("bare /gate redirects to the scanner explainer", async ({ page }) => {
    await page.goto("/gate");
    await expect(page).toHaveURL(/\/gate-scanner$/);
  });

  test("scanner Back reverses the previous step instead of jumping home", async ({ page }) => {
    await page.goto("/gate-scanner");
    await page.goto("/gate/example");
    await page.getByRole("navigation", { name: "Leave the scanner" }).getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/gate-scanner$/);
  });

  test("scanner Back on a fresh tab falls back to the scanner explainer, not a dead end", async ({ page }) => {
    await page.goto("/gate/example");
    await page.getByRole("navigation", { name: "Leave the scanner" }).getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/gate-scanner$/);
  });

  test("help Back returns to the previous page step by step", async ({ page }) => {
    await page.goto("/gate-scanner");
    await page.goto("/help");
    expect(await scrollY(page)).toBe(0);
    await page.getByRole("button", { name: "Back" }).first().click();
    await expect(page).toHaveURL(/\/gate-scanner$/);
  });

  test("find Back returns to the previous page step by step", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/help");
    await page.goto("/find");
    expect(await scrollY(page)).toBe(0);
    const back = page.locator('[aria-label="Back"]').first();
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/\/help$/);
  });

  test("pages opened from a scrolled page start at the top, and Back restores the earlier spot", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await page.goto("/help", { waitUntil: "networkidle" });
    // Let hydration finish so the initial "open at top" scroll has already run.
    await page.waitForTimeout(1000);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const started = performance.now();
          const step = () => {
            window.scrollTo(0, 300);
            if (window.scrollY > 50 || performance.now() - started > 3000) resolve();
            else requestAnimationFrame(step);
          };
          step();
        }),
    );
    await page.waitForTimeout(200);
    const before = await scrollY(page);
    expect(before, "help page should be scrollable").toBeGreaterThan(50);
    await page.goto("/find");
    await page.waitForTimeout(300);
    expect(await scrollY(page)).toBe(0);
    await page.locator('[aria-label="Back"]:visible').first().click();
    await expect(page).toHaveURL(/\/help$/);
    await page.waitForTimeout(400);
    expect(await scrollY(page)).toBeGreaterThan(50);
  });

  for (const route of ["/help", "/find", "/gate/example", "/gate-scanner", "/account/settings", "/admin"]) {
    test(`${route} opens at the top`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 500 });
      await page.goto(route);
      await page.waitForTimeout(500);
      expect(await scrollY(page)).toBe(0);
    });
  }

  test("door-code input shows a single focus ring", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/gate/wave5d-unknown-door-token");
    const input = page.getByLabel("Door code");
    await expect(input).toBeVisible();
    await input.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    if (await input.evaluate((el) => el.matches(":focus-visible"))) {
      const shadow = await input.evaluate((el) => getComputedStyle(el).boxShadow);
      expect(shadow === "none" || shadow === "").toBeTruthy();
    }
  });

  test("account and admin loading screens keep loading text screen-reader only", async () => {
    for (const file of ["src/app/account/loading.tsx", "src/app/admin/loading.tsx", "src/app/admin/mfa/enroll/page.tsx", "src/app/admin/mfa/verify/page.tsx"]) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/<p[^>]*>\s*Loading/);
      expect(source, file).toContain("w5d-sr");
    }
    const flows = readFileSync("src/components/account/security/LiveFlows.tsx", "utf8");
    expect(flows).toContain('<span className="w5d-sr">{body}</span>');
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`help and find have no overflow and visible focus (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of widths) {
        await page.setViewportSize(size);
        for (const route of ["/help", "/find"]) {
          const response = await page.goto(route);
          expect(response?.status(), route).toBeLessThan(400);
          expect(await overflow(page), `${route} ${size.width}`).toBeLessThanOrEqual(1);
        }
      }
      await page.goto("/help");
      const search = page.getByPlaceholder("Search help");
      await search.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      const ring = await search.evaluate((el) => {
        const label = el.closest("label") ?? el;
        const cs = getComputedStyle(label);
        return { visible: el.matches(":focus-visible"), outline: cs.outlineStyle, width: cs.outlineWidth };
      });
      if (ring.visible) {
        expect(ring.outline).not.toBe("none");
        expect(parseFloat(ring.width)).toBeGreaterThanOrEqual(2);
      }
      await axe(page);
      await page.goto("/find");
      await axe(page);
    });
  }

  for (const route of ["/account/settings", "/account/saved"]) {
    test(route + " Back on a fresh tab returns to the home menu", async ({ page, context, baseURL }) => {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const id = "00000000-0000-4000-8000-00000000005d";
      const payload = Buffer.from(JSON.stringify({ exp, sub: id })).toString("base64url");
      const session = {
        access_token: "e30." + payload + ".wave5d-account-test",
        refresh_token: "wave5d-refresh",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: exp,
        user: { id, aud: "authenticated", email: "wave5d@example.com" },
      };
      await context.addCookies([{
        name: "sb-127-auth-token",
        value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
        url: baseURL!,
      }]);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page).toHaveURL(new RegExp(route + "$"));
      const back = page.locator("a.ac-back");
      await expect(back).toHaveAttribute("href", "/?menu=1");
      expect(await page.evaluate(() => window.history.length)).toBeLessThanOrEqual(2);
      await back.click();
      await expect(page).toHaveURL(/\/\?menu=1$/);
    });
  }

  test("fresh-tab Back preserves link destinations and falls back only when needed", async ({ browser, baseURL }) => {
    const cases: { href: string | null; expected: string }[] = [
      { href: "/?menu=1", expected: "/?menu=1" },
      { href: "/", expected: "/" },
      { href: "/help", expected: "/help" },
      { href: null, expected: "/gate-scanner" },
      { href: "", expected: "/gate-scanner" },
      { href: "#", expected: "/gate-scanner" },
    ];
    for (const item of cases) {
      const context = await browser.newContext({ baseURL });
      try {
        await context.addInitScript(() => localStorage.setItem("myticket_consent", "declined"));
        const page = await context.newPage();
        await page.goto("/gate/example", { waitUntil: "networkidle" });
        await page.evaluate((href) => {
          const link = document.createElement("a");
          link.textContent = "Test Back";
          link.setAttribute("data-step-back", "");
          if (href !== null) link.setAttribute("href", href);
          document.querySelector(".gate-exits")!.appendChild(link);
        }, item.href);
        await page.getByText("Test Back", { exact: true }).click();
        await expect(page, String(item.href)).toHaveURL(new URL(item.expected, baseURL).href);
      } finally {
        await context.close();
      }
    }
  });

  test("scanner content does not stack another full-screen height or top safe area", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ["/gate/example", "/gate/wave5d-unknown-door-token"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      const style = await page.locator(".gate-shell .gate").first().evaluate((node) => {
        const css = getComputedStyle(node);
        return { minHeight: css.minHeight, paddingTop: css.paddingTop };
      });
      expect(style, route).toEqual({ minHeight: "0px", paddingTop: "12px" });
    }
  });
});

test("account security reserves consent space once on mobile and desktop", async ({ page, context, baseURL }) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const id = "00000000-0000-4000-8000-00000000005d";
  const payload = Buffer.from(JSON.stringify({ exp, sub: id })).toString("base64url");
  const session = {
    access_token: "e30." + payload + ".wave5d-account-test",
    refresh_token: "wave5d-refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: exp,
    user: { id, aud: "authenticated", email: "wave5d@example.com" },
  };
  await context.addCookies([{
    name: "sb-127-auth-token",
    value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
    url: baseURL!,
  }]);

  // Show the banner for this test; the shared setup declines consent.
  await page.addInitScript(() => localStorage.removeItem("myticket_consent"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/password", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/account\/password$/);
  await expect(page.locator(".as-root")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in to continue" })).toHaveCount(0);
  await expect(page.locator(".mt-consent")).toBeVisible();

  for (const width of [390, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const desktop = width >= 1024;
    const footer = page.locator(".as-root > .as-desk-chrome footer.hm-foot");
    if (desktop) await expect(footer).toBeVisible();
    else await expect(footer).toBeHidden();
    await expect.poll(async () => page.evaluate((desktop) => {
      const reserve = Number.parseFloat(document.documentElement.style.getPropertyValue("--mt-consent-reserve"));
      const root = document.querySelector(".as-root")!;
      const footer = document.querySelector(".as-root > .as-desk-chrome footer.hm-foot")!;
      const padding = Number.parseFloat(getComputedStyle(root).paddingBottom);
      const body = Number.parseFloat(getComputedStyle(document.body).paddingBottom);
      if (!(reserve > 0) || body !== 0) return false;
      if (!desktop) return Math.abs(padding - reserve) <= 1;
      const gap = document.documentElement.scrollHeight - (footer.getBoundingClientRect().bottom + window.scrollY);
      const footerPadding = Number.parseFloat(getComputedStyle(footer).paddingBottom);
      return padding === 0 && gap <= 1 && Math.abs(footerPadding - (32 + reserve)) <= 1;
    }, desktop), { message: "/account/password at " + width }).toBe(true);
  }
});
