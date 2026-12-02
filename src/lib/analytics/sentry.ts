import { isSecretTicketPath, scrubAnalyticsEvent, scrubSentryBreadcrumb, ticketPageSeen } from "./sanitize-url";

export function initSentry(): void {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  void import("@sentry/nextjs").then((Sentry) => {
    if (Sentry.getClient()) return;
    Sentry.init({
      dsn,
      tracesSampleRate: 0,
      beforeSend(event) {
        if (ticketPageSeen()) return null;
        const clean = scrubAnalyticsEvent(event);
        const url = clean.request?.url ?? "";
        try {
          if (isSecretTicketPath(new URL(url, "https://myticket.gh").pathname)) return null;
        } catch {
          /* Keep the scrubbed event when the URL cannot be parsed. */
        }
        return clean;
      },
      beforeBreadcrumb(crumb) {
        return scrubSentryBreadcrumb(crumb);
      },
    });
  });
}