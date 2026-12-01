import { describe, expect, it } from "vitest";
import { sanitizeUrlForAnalytics } from "@/lib/analytics/sanitize-url";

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
});