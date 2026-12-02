import { describe, expect, it } from "vitest";
import { isSecretTicketPath, sanitizeUrlForAnalytics, scrubAnalyticsEvent } from "@/lib/analytics/sanitize-url";

describe("sanitizeUrlForAnalytics", () => {
  it("strips sensitive query params", () => {
    const url =
      "https://myticket.gh/design-system?token=abc&code=123&magic=xyz&session=sess&keep=1";
    expect(sanitizeUrlForAnalytics(url)).toBe(
      "https://myticket.gh/design-system?keep=1",
    );
  });

  it("strips token-like params case-insensitively", () => {
    const url = "https://x.test/path?TOKEN=secret&CODE=1";
    expect(sanitizeUrlForAnalytics(url)).toBe("https://x.test/path");
  });

  it("returns path-only on parse errors", () => {
    expect(sanitizeUrlForAnalytics("/relative?code=1")).toBe("/relative");
  });

  it("redacts ticket links in paths, referrers, and breadcrumb urls", () => {
    expect(sanitizeUrlForAnalytics("https://myticket.gh/c/mt_secretvalue")).toBe(
      "https://myticket.gh/c/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/pass/abcdEFGHijklMNOP")).toBe(
      "https://myticket.gh/pass/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("/c/free_11111111-1111-1111-1111-111111111111?token=abc")).toBe(
      "/c/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/e/night/mt_abcdefghijklmnopqrstuvwxyz")).toBe(
      "https://myticket.gh/e/night/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/e/example-listening")).toBe(
      "https://myticket.gh/e/example-listening",
    );
    const clean = scrubAnalyticsEvent({
      request: {
        url: "https://myticket.gh/pass/abcdEFGHijklMNOP",
        headers: { Referer: "https://myticket.gh/c/mt_secretvalue" },
      },
      breadcrumbs: [
        {
          data: {
            url: "https://myticket.gh/api/tickets/pass?token=abcdEFGHijklMNOP",
            from: "/c/mt_secretvalue",
            to: "/e/example-listening",
          },
        },
      ],
    });
    expect(clean.request?.url).toBe("https://myticket.gh/pass/[redacted]");
    expect(clean.request?.headers?.Referer).toBe("https://myticket.gh/c/[redacted]");
    expect(clean.breadcrumbs?.[0]?.data?.url).toBe("https://myticket.gh/api/tickets/pass");
    expect(clean.breadcrumbs?.[0]?.data?.from).toBe("/c/[redacted]");
    expect(clean.breadcrumbs?.[0]?.data?.to).toBe("/e/example-listening");
    expect(isSecretTicketPath("/c/mt_secretvalue")).toBe(true);
    expect(isSecretTicketPath("/pass/abcdEFGHijklMNOP")).toBe(true);
    expect(isSecretTicketPath("/e/example-listening")).toBe(false);
  });
});