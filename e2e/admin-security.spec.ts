import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const REMOTE = "http://127.0.0.1:3101";

const ADMIN_API_PATHS = [
  "/api/admin/payout-release",
  "/api/admin/payout-freeze",
  "/api/admin/payout-rules",
  "/api/admin/reports",
  "/api/admin/sales-holds",
  "/api/admin/name-check",
  "/api/admin/refund-details-decision",
  "/api/admin/refund-details-link",
] as const;

async function rememberConsent(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
}

async function expectAccessible(page: Page, exclude: string[] = []) {
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
  for (const selector of exclude) builder = builder.exclude(selector);
  const results = await builder.analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function expectAdminApiFailClosed(
  request: APIRequestContext,
  path: string,
  options?: { origin?: string; cookie?: string },
) {
  const origin = options?.origin ?? "";
  for (const method of ["GET", "POST"] as const) {
    const response = await request.fetch(`${origin}${path}`, {
      method,
      maxRedirects: 0,
      failOnStatusCode: false,
      headers: options?.cookie ? { cookie: options.cookie } : undefined,
    });
    expect(response.status(), `${method} ${origin}${path}`).toBeGreaterThanOrEqual(401);
    expect(response.status(), `${method} ${origin}${path}`).toBeLessThan(500);
    expect(response.headers()["location"], `${method} ${origin}${path} redirected`).toBeUndefined();
    expect(response.headers()["content-type"] ?? "", `${method} ${origin}${path}`).toMatch(/application\/json/);
    const body = (await response.json()) as { error?: unknown };
    expect(typeof body.error, `${method} ${origin}${path} JSON error`).toBe("string");
    expect(["unauthorized", "forbidden", "mfa_required", "not_found"]).toContain(body.error);
  }
}

test.describe("admin security", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  test("unauthenticated /admin fails closed to sign-in", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/auth\/sign-in/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expectAccessible(page, [".af-pp"]);
  });

  test("admin sign-in surface is reachable and accessible", async ({ page }) => {
    await page.goto("/admin/sign-in");
    await expect(page.getByRole("heading", { name: "My Ticket Admin" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in with Google" })).toBeVisible();
    await expectAccessible(page);
  });

  test("unauthenticated /api/admin/* returns JSON errors with no redirect", async ({ request }) => {
    for (const path of ADMIN_API_PATHS) {
      await expectAdminApiFailClosed(request, path);
    }
  });

  test("a forged or malformed session cookie is rejected fail-closed with 401 unauthorized on /api/admin/*", async ({
    request,
  }) => {
    const cookie = "sb-127-auth-token=not-a-real-session; sb-access-token=forged-session";
    for (const path of ADMIN_API_PATHS) {
      for (const method of ["GET", "POST"] as const) {
        const response = await request.fetch(path, {
          method,
          maxRedirects: 0,
          failOnStatusCode: false,
          headers: { cookie },
        });
        expect(response.status(), `${method} ${path}`).toBe(401);
        expect(response.headers()["location"], `${method} ${path} redirected`).toBeUndefined();
        expect(response.headers()["content-type"] ?? "", `${method} ${path}`).toMatch(/application\/json/);
        await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
      }
    }
  });

  test("staging remote /api/admin/* including limit-request fails closed", async ({ request }) => {
    await expectAdminApiFailClosed(request, "/api/admin/limit-request", { origin: REMOTE });
    await expectAdminApiFailClosed(request, "/api/admin/payout-release", { origin: REMOTE });
  });

  test("unauthenticated /admin/payouts redirects and the sign-in page stays accessible", async ({ page }) => {
    await page.goto("/admin/payouts");
    await expect(page).toHaveURL(/\/auth\/sign-in/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expectAccessible(page, [".af-pp"]);
  });
});
