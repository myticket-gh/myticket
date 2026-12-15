# Sentry on staging

Checked from the repo only. No Sentry project setting was changed.

## What is wired

The client reads `NEXT_PUBLIC_SENTRY_DSN` in `src/lib/analytics/sentry.ts`. `initSentry` returns immediately when that value is empty. When it is set, the client dynamically imports `@sentry/nextjs` and calls `Sentry.init` with `tracesSampleRate: 0`. `beforeSend` drops the event on a ticket path and scrubs the rest. `AnalyticsProvider` calls `initSentry` only after analytics consent is granted, and it skips ticket pages.

`.env.example` also lists `SENTRY_DSN`. Nothing in `src/` reads `SENTRY_DSN`. There is no `sentry.server.config.ts`, no `sentry.edge.config.ts`, and no `Sentry.init` on the server. A server exception is not sent by this code.

## Does an error reach Sentry on staging?

UNCERTAIN. This checkout cannot see the Cloudflare staging value of `NEXT_PUBLIC_SENTRY_DSN`. If that value is empty, the client never calls `Sentry.init`, so an error does not reach Sentry. If it is set, a browser error on a non-ticket page can be sent after the visitor grants analytics consent. A server error still is not sent. I did not raise a test exception.
