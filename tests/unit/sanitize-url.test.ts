import { describe, expect, it } from "vitest";
import {
  isSecretTicketPath,
  noteTicketPage,
  resetTicketPageSeen,
  sanitizeUrlForAnalytics,
  scrubAnalyticsEvent,
  scrubSentryBreadcrumb,
  ticketPageSeen,
} from "@/lib/analytics/sanitize-url";
import { scrubPostHogProperties } from "@/lib/analytics/posthog";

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
    expect(sanitizeUrlForAnalytics("https://myticket.gh/refund-details/abc")).toBe(
      "https://myticket.gh/refund-details/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("/refund-details/0123456789abcdef0123456789abcdef")).toBe(
      "/refund-details/[redacted]",
    );
    expect(isSecretTicketPath("/refund-details/abc")).toBe(true);
    expect(isSecretTicketPath("/refunds")).toBe(false);
  });

  it("redacts /tickets/<token> and /claim/<token> path segments", () => {
    expect(sanitizeUrlForAnalytics("https://myticket.gh/tickets/mt_secretvalue/receipt")).toBe(
      "https://myticket.gh/tickets/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("/tickets/free_11111111-1111-1111-1111-111111111111")).toBe(
      "/tickets/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/claim/abcdEFGHijklMNOP")).toBe(
      "https://myticket.gh/claim/[redacted]",
    );
    expect(sanitizeUrlForAnalytics("/claim/shortclaimtoken/code")).toBe("/claim/[redacted]");
    expect(sanitizeUrlForAnalytics("https://myticket.gh/tickets/example")).toBe(
      "https://myticket.gh/tickets/example",
    );
    expect(sanitizeUrlForAnalytics("/tickets/past")).toBe("/tickets/past");
    expect(sanitizeUrlForAnalytics("/claim/used")).toBe("/claim/used");
    expect(isSecretTicketPath("/tickets/mt_secretvalue")).toBe(true);
    expect(isSecretTicketPath("/claim/abcdEFGHijklMNOP")).toBe(true);
  });

  it("redacts reference, ref, and pass, and ticket values anywhere in the URL", () => {
    expect(sanitizeUrlForAnalytics("https://myticket.gh/e/night?reference=mt_secretvalue&keep=1")).toBe(
      "https://myticket.gh/e/night?keep=1",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/e/night?ref=free_secretvalue&pass=pk_secretvalue")).toBe(
      "https://myticket.gh/e/night",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/find?q=mt_secretvalue")).toBe(
      "https://myticket.gh/find?q=[redacted]",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/e/night?note=see-free_secretvalue.end")).toBe(
      "https://myticket.gh/e/night?note=see-[redacted].end",
    );
    expect(sanitizeUrlForAnalytics("https://myticket.gh/e/night?note=see-pk_secretvalue")).not.toContain("pk_");
  });

  it("scrubs request data and extra, and drops ticket API fetch breadcrumbs", () => {
    const clean = scrubAnalyticsEvent({
      request: {
        url: "https://myticket.gh/e/night?reference=mt_secretvalue",
        data: { reference: "mt_secretvalue", note: "https://myticket.gh/c/free_secretvalue" },
        query_string: "reference=mt_secretvalue&keep=1",
      },
      extra: { link: "https://myticket.gh/pass/abcdEFGHijklMNOP?pass=pk_secretvalue" },
      breadcrumbs: [
        { category: "fetch", data: { url: "https://myticket.gh/api/tickets/pass?token=abcdEFGHijklMNOP" } },
        { category: "fetch", data: { url: "https://myticket.gh/api/checkout/status?reference=mt_secretvalue" } },
        { category: "navigation", data: { to: "/e/night?ref=free_secretvalue" } },
      ],
    });
    const dumped = JSON.stringify(clean);
    expect(dumped).not.toContain("mt_");
    expect(dumped).not.toContain("free_");
    expect(dumped).not.toContain("pk_");
    expect(clean.breadcrumbs?.some((crumb) => String(crumb.data?.url ?? "").includes("/api/tickets/"))).toBe(false);
    expect(clean.breadcrumbs?.some((crumb) => String(crumb.data?.url ?? "").includes("/api/checkout/status"))).toBe(false);
    expect(clean.breadcrumbs?.some((crumb) => crumb.category === "navigation")).toBe(true);
    expect(scrubSentryBreadcrumb({ category: "fetch", data: { url: "https://myticket.gh/api/tickets/pass?token=abc" } })).toBeNull();
    expect(scrubSentryBreadcrumb({ category: "xhr", data: { url: "https://myticket.gh/api/checkout/status?reference=mt_secretvalue" } })).toBeNull();
    expect(scrubSentryBreadcrumb({ category: "navigation", data: { to: "/e/night?pass=pk_secretvalue" } })?.data?.to).toBe("/e/night");
    expect(String(clean.extra?.link ?? "")).toContain("[redacted]");
    expect(String(clean.extra?.link ?? "")).not.toContain("abcdEFGHijklMNOP");
  });

  it("redacts ticket references in every Sentry string, including exceptions", () => {
    let deep: unknown = "mt_secretvalue";
    for (let i = 0; i < 30; i += 1) deep = { nest: deep };
    const event = {
      message: "failed https://myticket.gh/c/mt_secretvalue",
      exception: { values: [{ type: "Error", value: "ticket free_secretvalue" }] },
      tags: { page: "pk_secretvalue" },
      contexts: { trace: { description: "https://myticket.gh/pass/abcdEFGHijklMNOP" } },
      logentry: { message: "see mt_secretvalue" },
      deep,
    };
    const dumped = JSON.stringify(scrubAnalyticsEvent(event));
    expect(dumped).not.toContain("mt_");
    expect(dumped).not.toContain("free_");
    expect(dumped).not.toContain("pk_");
    expect(dumped).not.toContain("abcdEFGHijklMNOP");
  });

  it("redacts ticket references in every PostHog property", () => {
    const props = scrubPostHogProperties({
      $current_url: "https://myticket.gh/e/night?reference=mt_secretvalue",
      note: "free_secretvalue",
      nested: { link: "https://myticket.gh/c/pk_secretvalue" },
    });
    const dumped = JSON.stringify(props);
    expect(dumped).not.toContain("mt_");
    expect(dumped).not.toContain("free_");
    expect(dumped).not.toContain("pk_");
  });

  it("scrubs ticket references, phones, and emails in object keys", () => {
    const clean = scrubAnalyticsEvent({
      extra: {
        "mt_secretvalue": "kept",
        "buyer@example.test": "kept",
        "+233241110142": "kept",
        token: "kept",
        note: "ordinary",
      },
    });
    const dumped = JSON.stringify(clean);
    expect(dumped).not.toContain("mt_secretvalue");
    expect(dumped).not.toContain("buyer@example.test");
    expect(dumped).not.toContain("+233241110142");
    expect(dumped).not.toContain('"token"');
    expect(dumped).toContain("ordinary");
    expect(dumped).toContain("kept");
  });

  it("still sends a scrubbed event when a value cannot be cloned", () => {
    const clean = scrubAnalyticsEvent({
      message: "failed mt_secretvalue",
      extra: { note: "ordinary", leak: function secret() { return "mt_secretvalue"; } },
    });
    const dumped = JSON.stringify(clean);
    expect(dumped).not.toContain("mt_secretvalue");
    expect(dumped).toContain("ordinary");
    expect(dumped).not.toContain("function secret");
  });

  it("stops analytics for the rest of the session after a ticket page", () => {
    resetTicketPageSeen();
    noteTicketPage("/e/example-listening");
    expect(ticketPageSeen()).toBe(false);
    noteTicketPage("/c/mt_secretvalue");
    expect(ticketPageSeen()).toBe(true);
    noteTicketPage("/");
    expect(ticketPageSeen()).toBe(true);
  });
});