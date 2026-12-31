"use client";

import { useEffect } from "react";
import Link from "next/link";

const GLOBAL_ERROR_CSS = [
  ":root { color-scheme: light dark; --bg: #f8f8f8; --card: #ffffff; --ink: #111111; --muted: #525252; --border: rgba(17,17,17,.1); --accent: #111111; --accent-ink: #ffffff; --soft: #ececec; }",
  "@media (prefers-color-scheme: dark) { :root { --bg: #151515; --card: #1f1f1f; --ink: #f5f5f5; --muted: #a3a3a3; --border: rgba(255,255,255,.12); --accent: #f5f5f5; --accent-ink: #111111; --soft: #2a2a2a; } }",
  "* { box-sizing: border-box; }",
  'body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: var(--bg); color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }',
  ".mt-err-card { width: 100%; max-width: 440px; background: var(--card); border: 1px solid var(--border); border-radius: 20px; padding: 32px 28px; text-align: center; }",
  ".mt-err-brand { margin: 0 0 12px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }",
  ".mt-err-title { margin: 0 0 10px; font-size: 24px; line-height: 1.2; letter-spacing: -.02em; }",
  ".mt-err-line { margin: 0 0 24px; font-size: 15px; line-height: 1.5; color: var(--muted); }",
  ".mt-err-actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }",
  ".mt-err-btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 20px; border-radius: 999px; border: 0; font-size: 15px; font-weight: 600; text-decoration: none; cursor: pointer; background: var(--accent); color: var(--accent-ink); }",
  ".mt-err-btn-soft { background: var(--soft); color: var(--ink); }",
].join("\n");

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    void import("@sentry/nextjs")
      .then((Sentry) => {
        if (Sentry.getClient()) Sentry.captureException(error);
      })
      .catch(() => undefined);
  }, [error]);

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>Something went wrong · My Ticket</title>
        <style>{GLOBAL_ERROR_CSS}</style>
      </head>
      <body>
        <main className="mt-err-card" role="main">
          <p className="mt-err-brand">My Ticket</p>
          <h1 className="mt-err-title">Something went wrong</h1>
          <p className="mt-err-line">We hit a temporary snag loading this page. Please try again.</p>
          <div className="mt-err-actions">
            <button type="button" className="mt-err-btn" onClick={() => reset()}>
              Try again
            </button>
            <Link className="mt-err-btn mt-err-btn-soft" href="/">
              Go to homepage
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
