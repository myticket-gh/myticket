import { sanitizeUrlForAnalytics } from "./sanitize-url";
import { shouldCaptureAnalytics, type ConsentState } from "./consent";

let posthog: import("posthog-js").PostHog | null = null;

export function initPostHog(): void {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com";
  if (!key) return;
  if (posthog) return;
  void import("posthog-js").then(({ default: ph }) => {
    ph.init(key, { api_host: host, autocapture: false, capture_pageview: false });
    posthog = ph;
  });
}

export function trackPageview(url: string, consent: ConsentState = "granted"): void {
  if (!shouldCaptureAnalytics(consent)) return;
  const clean = sanitizeUrlForAnalytics(url);
  posthog?.capture("$pageview", { $current_url: clean });
}