# Audit changelog

Merged into `staging`. Concise record of Task 0, Wave 1, and Wave 2.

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

## Wave 2 — PR #67 (`be5571e2`)

- Added atomic `public.bump_rate_limit` with dual identifier + Ghana NAT IP keying.
- Limited checkout, find, pass, gate, contact, and report requests return `429` with `Retry-After`.

## Wave 2 — PR #68 (`dfba85b4`)

- WhatsApp example fixtures stay in local preview. Catalogue misses on staging and production return no events.
- Graph API timeouts stay retryable so outbox rows remain pending for the minute worker.

## Wave 2 — PR #69 (`5af30596`)

- Remediated high CVEs (`zod` 4.6.7; pinned `postcss`, `ws`, `tinypool`) and added admin/transfer e2e specs.
- Recorded Wave 1 invariants in `AGENTS.md`.

## Wave 2 — PR #66 (`c3dd1902`)

- Gate scans record the verified ticket `token`, so multi-ticket orders check in the scanned ticket.
- Poster upload validates JPEG/PNG/WebP magic bytes and a 5 MB cap. Migration `20261222040000_event_posters_bucket.sql` adds the public `event-posters` bucket.

## Wave 3A — PR #70 (`eebbb381`)

- Covering indexes for unindexed public foreign keys, including `orders`, `tickets`, `refunds`, and `payments`.
- Consolidated duplicate permissive RLS policies without changing `anon` / `authenticated` access.

## Wave 3B — PR #71 (`78c87600`)

- Accessible `loading.tsx` and `error.tsx` boundaries on checkout, organiser, admin, and account routes.

## D1 — PR #72 (`4038a5f5`)

- Luma tokens in `tokens.css` and shared primitive consolidation.

## D2C — PR #73 (`0bb94b39`)

- Organiser declutter, 44px controls, 16px inputs, and 24px `.os-inline` rows so mobile Save stays in frame.

## D2B — PR #74 (`a80663d5`)

- Unified `/events`, `/category/[slug]`, and simplified search filters.

## D2A — PR #75 (`fa1b5935`)

- Option 1 homepage hero, 240px Featured snap-rail, and 88px mobile feed rows.

## Waves 1–4 — staging UI consistency

- Wave 1 (#83): speed, Worker stability, no-flash Back navigation, `/account/delete`, and security hardening.
- Wave 2 (#85): centred homepage hero, city picker spacing and dark selected state, event map, and MoMo selection.
- Wave 3 (#84): standalone sign-in, organizer draft reopening, refunds, signed-out Create Event gating, and gate cleanup. `DocumentTitleGuard` keeps the title across client navigation.
- Wave 4: report and filter option gaps with cohesive dark selected states; one focus ring on fields; one `SiteFooter` with full city names; dark pages `#151515` including system-dark help text; `/help` and `/auth/passkey` headings; 44px search and password toggle; cookie banner no longer covers open sheets or footer links; homepage hero is a solid page background with a larger, bolder headline and more space below the nav.
