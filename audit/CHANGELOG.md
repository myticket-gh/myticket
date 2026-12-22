# Audit changelog

Merged into `staging`. Concise record of Task 0 and Wave 1.

## Task 0 — PR #61 (`2016592b`)

- Parameterized Supabase clients with generated `Database` types and retired Drizzle (`schema.ts`, `drizzle-kit`, `db:check`).
- Isolated Wrangler `env.staging` / `env.production` and moved staging Turnstile test keys under `env.staging`.
- Added Vitest clean-env setup and `npm run test:gates`.

## Wave 1 — PR #62 (`06f33faf`)

- `GET /api/tickets/pass` returns `405`. Passes load from `POST` with a JSON claim or an `HttpOnly; SameSite=Lax` session cookie.
- Analytics URL sanitization redacts `/tickets/<token>` and `/claim/<token>`.

## Wave 1 — PR #63 (`63a5280f`)

- Locked `apply_coupon` to held orders. `amount_mismatch` is terminal and refunds the first mismatch only.
- Cancelled-event in-flight payments refund the full buyer total. Live `partly_refunded` seats count in `create_hold` and `mark_order_paid`.
- Added `list_unissued_paid_refs` and a minute-worker sweep that re-issues paid orders still missing tickets.

## Wave 1 — PR #64 (`e90b37bd`)

- Production returns 404 for `/preview/*` and `/api/demo/*`.
- `/api/admin/*` uses the same Cloudflare Access, allowlist, and AAL2 guard as `/admin`, with JSON 404/401/403 and no redirect.
- Revoked `anon` EXECUTE on privileged `SECURITY DEFINER` RPCs while keeping public buyer/token RPCs callable.

## Wave 1 — PR #65 (`6a389a81`)

- Paystack secrets are env-aware: live keys only in production with `MYTICKET_PAYSTACK_ALLOW_LIVE=true`. Staging stays `sk_test_` only.
- Transient webhook verify / `mark_order_paid` / `mark_featured_paid` failures drop `inbox_events` and return `503`. A failed inbox delete logs and returns `500`.
- `runMinute` fails the scheduled Worker when `/api/internal/minute-worker` is non-2xx.
