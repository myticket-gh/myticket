import { expect, test } from "@playwright/test";

test.describe("Wave 5A auth-aware edge cache headers & alias redirects", () => {
  test("sets private, no-store when an auth cookie is present and never publicly caches signed-in responses", async ({ request }) => {
    for (const path of ["/", "/events", "/help"]) {
      const res = await request.get(path, {
        headers: {
          cookie: "sb-qpomuthjhpjivauuvjso-auth-token=test-session",
        },
      });
      expect(res.status()).toBe(200);
      const cc = res.headers()["cache-control"] ?? "";
      expect(cc).toContain("private");
      expect(cc).toContain("no-store");
      expect(cc).not.toContain("public");
      expect(cc).not.toContain("s-maxage");
    }
  });

  test("sets public edge caching headers on signed-out public pages", async ({ request }) => {
    for (const path of ["/", "/events", "/help", "/privacy", "/terms", "/e/highlife-sundays-live"]) {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      const cc = res.headers()["cache-control"] ?? "";
      const cdnCc = res.headers()["cdn-cache-control"] ?? "";
      expect(cc).toContain("public");
      expect(cc).toContain("s-maxage=30");
      expect(cc).toContain("stale-while-revalidate=300");
      expect(cdnCc).toContain("s-maxage=30");
    }
  });

  test("redirects common login and gate alias URLs without 404 dead ends", async ({ request }) => {
    for (const [from, to] of [
      ["/login", "/auth/sign-in"],
      ["/signin", "/auth/sign-in"],
      ["/signup", "/auth/sign-in"],
      ["/register", "/auth/sign-in"],
      ["/gate", "/gate-scanner"],
    ] as const) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect([301, 302, 307, 308]).toContain(res.status());
      expect(res.headers()["location"]).toContain(to);
    }
  });
});
