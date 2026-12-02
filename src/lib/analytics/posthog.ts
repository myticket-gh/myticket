import { isSecretTicketPath, sanitizeUrlForAnalytics, scrubAnalyticsTree, ticketPageSeen } from "./sanitize-url";
import { shouldCaptureAnalytics, type ConsentState } from "./consent";

let posthog: import("posthog-js").PostHog | null = null;

export function initPostHog(): void {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com";
  if (!key) return;
  if (posthog) return;
  void import("posthog-js").then(({ default: ph }) => {
    ph.init(key, {
      api_host: host,
      autocapture: false,
      capture_pageview: false,
      before_send: (event) => {
        if (!event || ticketPageSeen()) return null;
        event.properties = scrubPostHogProperties(event.properties);
        const current = event.properties.$current_url;
        if (typeof current === "string") {
          try {
            if (isSecretTicketPath(new URL(current, "https://myticket.gh").pathname)) return null;
          } catch {
            /* A bad URL stays redacted and is not dropped here. */
          }
        }
        return event;
      },
    });
    posthog = ph;
  });
}

export function scrubPostHogProperties(properties: Record<string, unknown>): Record<string, unknown> {
  return scrubAnalyticsTree(properties) as Record<string, unknown>;
}

export function neutralizeAnalytics(): void {
  posthog?.opt_out_capturing();
}

export function trackPageview(url: string, referrer = "", consent: ConsentState = "granted"): void {
  if (!shouldCaptureAnalytics(consent) || ticketPageSeen()) return;
  try {
    if (isSecretTicketPath(new URL(url, "https://myticket.gh").pathname)) return;
  } catch {
    return;
  }
  const clean = sanitizeUrlForAnalytics(url);
  const from = referrer ? sanitizeUrlForAnalytics(referrer) : "";
  posthog?.capture("$pageview", from ? { $current_url: clean, $referrer: from } : { $current_url: clean });
}