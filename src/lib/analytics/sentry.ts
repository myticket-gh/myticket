import { sanitizeUrlForAnalytics } from "./sanitize-url";

export function initSentry(): void {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  void import("@sentry/nextjs").then((Sentry) => {
    if (Sentry.getClient()) return;
    Sentry.init({
      dsn,
      tracesSampleRate: 0,
      beforeSend(event) {
        if (event.request?.url) {
          event.request.url = sanitizeUrlForAnalytics(event.request.url);
        }
        return event;
      },
    });
  });
}