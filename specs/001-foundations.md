# Spec 001: Slice 0 — Foundations

**Status:** Draft for owner approval (1 Dec 2026).  
**Author:** Agent 01 (Architect).  
**Sources:** [`docs/SPEC.md`](../docs/SPEC.md) §4.0, §5, §9–13, §16; [`docs/DECISIONS.md`](../docs/DECISIONS.md) D-01–D-167; [`design/v13.1/`](../design/v13.1/) (HTML board source of truth).  
**Out of scope for this spec:** product features (events, checkout, QR, scanner, payouts), legal page content, real-money keys, production deploy.

No application code, migrations, or deploy config are written until the owner approves this document.

---

## 1. Purpose and exit criteria

Slice 0 delivers a **safe, empty, well-mapped** project: repo layout, CI, three environments (local + staging + prod locked), locked design tokens and core components, sign-in for every role, database tables with RLS and an RLS test suite, inbox/outbox with a minute worker (no business handlers yet), observability (PostHog EU + Sentry, consent-first), a shared rate-limit helper, and a consistent error-message style.

**Slice 0 is done when** (mirrors SPEC §4.0):

1. CI is green on the default PR checks for `spec/master-spec` and stacked feature branches.
2. RLS tests prove **Organiser A cannot read or write Organiser B’s rows** on every foundations table.
3. A **heartbeat job** runs at least once per minute on **Supabase staging** (pg_cron → pg_net → Worker), authenticated with `CRON_SECRET`, and writes a row visible in logs or a `worker_heartbeats` table.
4. The **design-system page** renders correctly on **iPhone Safari** (owner device class): tokens, primary/secondary buttons, a tier row, and a bottom sheet with focus trap.
5. Sign-in flows for **buyer, organiser, and admin** roles work against **staging** (test OAuth / test email / WhatsApp test allowlist only).
6. PostHog and Sentry receive **only consented, non-PII** events from staging; URL query tokens are stripped before capture (D-167/S30).

---

## 2. Repository layout

**Decision D-26, D-63, SPEC §9.3:** one plain repository (not a Turborepo monorepo until the native scanner exists).

```
myticket/
  README.md
  docs/                    # SPEC, DECISIONS, build notes (existing)
  design/                  # v13.1 board, tokens, COMPONENTS.md (existing)
  specs/                   # This file and later slice specs
  supabase/
    config.toml            # Local Supabase CLI (linked to staging for agents)
    migrations/            # Forward-only SQL, reviewed in PRs
    seed.sql               # Example-labelled sample rows only
    tests/                 # pgTAP or SQL tests for RLS (see §8)
  src/                     # Next.js App Router application root
    app/                   # Routes, layouts, design-system page
    components/            # UI from design system (Slice 0: core only)
    lib/                   # Shared helpers (db, auth, errors, rate-limit, analytics)
    styles/                # tokens imported from design/v13.1
  public/
  wrangler.jsonc           # Worker deploy config (keep_vars); ENVIRONMENT in vars only
  open-next.config.ts      # OpenNext Cloudflare adapter
  package.json
  .github/workflows/       # CI (see §3)
```

**Rules:**

- **Agents touch only the Supabase staging project** (London). Prod project exists but no agent migrations against it until the owner approves (D-11, §12).
- **Migrations are forward-only;** no editing applied migration files.
- **No secret values** in repo, CI logs, or PR bodies — names only (§14).
- **Sample data** in seed and UI must be labelled **"Example"** (D-24).
- **Branch naming:** feature work uses `cursor/<feature>-<suffix>`; spec work uses `spec/<name>` (this PR: `spec/001-foundations`).

**Uncertain:** exact OpenNext package version and whether **vinext** is preferred over `@opennextjs/cloudflare` — builders to benchmark on a hello-world deploy in Slice 0 implementation PR; default recommendation is **official OpenNext Cloudflare adapter** unless vinext measurably simplifies the Worker bundle.

---

## 3. Continuous integration

Runs on **pull_request** and **push** to `spec/master-spec` and `cursor/**` (budget minutes per §12 — no preview deploy on every draft push unless labelled `preview`).

| Job | What it checks | Fails the PR when |
|-----|----------------|-------------------|
| **secrets-scan** | grep/trufflehog-style patterns for `sk_live`, `sb_secret`, JWT-shaped strings in diff | Likely secret in commit |
| **lint** | ESLint on `src/` | Lint errors |
| **typecheck** | `tsc --noEmit` | Type errors |
| **unit** | Vitest (or Jest) for pure helpers: errors, rate-limit math, token stripping, fee helpers stub | Tests fail |
| **db-rls** | Supabase local or staging-linked CI: apply migrations + run `supabase/tests` RLS suite | Any RLS test fails |
| **build** | `next build` + OpenNext build artifact (no deploy) | Build fails |

**Not in Slice 0 CI (later slices):** Playwright e2e, Paystack webhooks, bundle 150 KB gate (Slice 1).

**Branch protection (owner action on GitHub):** require `db-rls`, `build`, and `typecheck` before merge to `spec/master-spec`; stacked PRs target the previous branch in the stack (§12).

**Tests agent (04) writes first** (this slice):

- `tests/unit/errors.test.ts` — maps internal codes to user copy; never exposes "422".
- `tests/unit/sanitize-url.test.ts` — strips `token`, `code`, `magic`, `session` query params before analytics.
- `tests/unit/rate-limit.test.ts` — window reset, 429 payload shape.
- `supabase/tests/rls/*.sql` — one file per table group (see §8).

---

## 4. Environments

| Environment | App host | Database | Payments / chat | Who uses it |
|-------------|----------|----------|-----------------|-------------|
| **Local** | `next dev` (optional `wrangler dev` smoke) | Supabase local **or** dedicated staging DB URL in `.env.local` (gitignored) | Paystack **test** keys optional; no real sends | Builders |
| **Staging** | Cloudflare **preview** Worker per PR + named **staging** Worker | Supabase **staging** (London) | Paystack test; WhatsApp **test** number + `MYTICKET_WHATSAPP_TEST_ALLOWLIST` | Agents, owner review |
| **Production** | Cloudflare production Worker | Supabase **prod** | Live keys | **Locked** until owner written approval (§4.6) |

**Staging Worker (OpenNext):** Build via Workers Builds (`opennextjs-cloudflare build`). There is no GitHub Actions deploy job. In `wrangler.jsonc`: set `keep_vars: true`, `preview_urls: false`, `workers_dev: true`. `vars` sets `ENVIRONMENT=staging` and Cloudflare's published Turnstile always-pass test keys (`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`) on this staging worker only. `keep_vars: true` leaves other dashboard runtime vars in place. Workers Builds does not copy wrangler `vars` into the Next build. `NEXT_PUBLIC_*` is inlined at build time, so `next.config.ts` copies the staging test site key into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` only when `WORKERS_CI=1` and the worker is the staging worker. The event page reads `cookies()`, so it renders per request, and `nodejs_compat` puts Worker vars on `process.env` for `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. **Other runtime vars** (Cloudflare dashboard): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, optional `NEXT_PUBLIC_POSTHOG_KEY`. **Worker secrets** (names only, §14): `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `ADMIN_ALLOWLIST_EMAILS`, etc. Local Wrangler: copy `.dev.vars.example` → `.dev.vars` (gitignored). Non-production branch preview builds are **disabled** in Cloudflare (preview URLs off; owner policy).

**Cloudflare Access on admin (code + owner dashboard):** Worker verifies `Cf-Access-Jwt-Assertion` on `/admin/*` when `CF_ACCESS_TEAM_DOMAIN` and `CF_ACCESS_AUD` are set (JWT validated with team JWKS via `jose`; if either env is unset, verification is skipped so staging behaves as now). Owner applies these **Zero Trust** settings (do not create via agent):

| Setting | Value |
|---------|--------|
| App type | Self-hosted |
| Application domain | `myticket-staging.theouterspacegh.workers.dev` |
| Path | `/admin` and `/admin/*` (sub-path protection) |
| Session duration | Default (e.g. 24h) |
| Identity providers | One-time PIN (email) |
| Policy — Action | Allow |
| Policy — Include | Emails — both owner/admin allow-list addresses (same as `ADMIN_ALLOWLIST_EMAILS`) |
| Policy — Require | (none beyond PIN for Slice 0) |

Copy the app's **Application AUD** tag into Worker var `CF_ACCESS_AUD` and the team domain (e.g. `yourteam.cloudflareaccess.com`) into `CF_ACCESS_TEAM_DOMAIN`. This gate is **in addition to** Supabase allow-list and admin TOTP (aal2).

**Admin MFA (Slice 0):** Google (or allow-listed) sign-in, then `/admin/mfa/enroll` or `/admin/mfa/verify` until Supabase session reaches **aal2**; fail-closed redirect from other `/admin/*` routes. Email/WhatsApp OTP does not satisfy admin (D-89). Passkey primary UI ships later; TOTP enrol + verify screens use the design system.

**Cron path (locked D-13, D-63):** Supabase `pg_cron` schedules `pg_net.http_post` every minute to `{STAGING_WORKER_URL}/api/internal/minute-worker` with header `Authorization: Bearer {CRON_SECRET}`. Worker validates secret, then may call Supabase service role for outbox lease logic (Slice 0: heartbeat only).

**Production:** no deploy workflow `workflow_dispatch` to prod without a GitHub Environment approval rule owned by the repo admin.

---

## 5. Database access library (Slice 0 decision)

**Recommendation: Drizzle ORM + `@supabase/supabase-js` (hybrid).**

| Layer | Library | Use |
|-------|---------|-----|
| Schema & migrations | **Drizzle** (`drizzle-kit` generating SQL into `supabase/migrations/`) | Single source of table types; matches Postgres-first money functions in later slices |
| Auth session & RLS reads | **supabase-js** (cookie/bearer session from Supabase Auth) | Google OAuth, magic links, RLS-enforced `select` from the browser and Server Components |
| Money / ticket mutations | **Postgres functions only** (RPC), called via supabase-js `rpc()` | SPEC §5.1 — no direct table updates from app code (Slice 1+) |

**Why not Drizzle-only:** Supabase Auth and RLS are first-class in supabase-js; fighting RLS with a generic SQL client adds risk.

**Why not supabase-js-only:** Typed schema, migration diffs, and shared types for Worker + tests are cleaner with Drizzle; aligns with blueprint direction (Appendix A) while keeping RLS.

**Why not Prisma:** Heavier edge bundle; migration workflow less aligned with raw SQL functions and pgTAP RLS tests.

**Slice 0 deliverable:** Drizzle schema files mirroring foundations tables (§7); `drizzle-kit push` or generate SQL reviewed into `supabase/migrations/`; generated types exported from `src/lib/db/schema`.

**Acceptance criteria:**

1. One migration creates foundations tables; Drizzle schema stays in sync (CI fails if drift — `drizzle-kit check` or compare hash).
2. Server code never uses Drizzle for `insert`/`update` on money tables (lint rule or code review checklist — enforced fully from Slice 1).

**Tests (04):** contract test that schema exports match migration snapshot (SQL dump hash or `drizzle-kit check`).

---

## 6. Design tokens and core components

**Source of truth:** [`design/v13.1/tokens.css`](../design/v13.1/tokens.css), [`tokens.json`](../design/v13.1/tokens.json), [`COMPONENTS.md`](../design/v13.1/COMPONENTS.md) (D-166).

### 6.1 Tokens to lock in Slice 0

Import into the Next app (CSS variables + optional JSON for tooling). Include **light and dark** (D-68, D-92):

- **Brand:** Paper, Sand, Line, Ink, Muted, Ember, Ember Deep, Gold, Forest (+ tints).
- **Semantic (D-92):** `--surface`, `--on-accent`, `--field-border`, `--ph`, `--danger`, `--ink-2`, note tints, `--gold-ink`.
- **Scanner (reference only in Slice 0):** valid / invalid / warn / black — used on design-system swatches, not full scanner page.
- **Typography:** Syne (display), Inter (body), JetBrains Mono (numbers/codes); ɛ/ɔ fallback to Inter (D-106).
- **Spacing/radius:** from `tokens.json` (`s1`–`s10`, `r-sm`–`r-full`).
- **Breakpoints:** phone `<768`, tablet `768–1023`, desktop `≥1024` (D-67).
- **Theme behaviour:** light default; `prefers-color-scheme` + later `data-theme` from account (Appearance is Slice 1 UI; CSS hooks exist in Slice 0).

**Banned styles (SPEC §10):** purple/blue gradients, glass/blur cards, 3D blobs — no utility classes for these in the design-system page.

### 6.2 Components to lock in Slice 0

Build React (or equivalent) equivalents documented in COMPONENTS.md:

| Component | Classes / behaviour | States to show on design-system page |
|-----------|---------------------|--------------------------------------|
| **Button primary** | `.btn.btn-primary` | default, `:active`, busy (`aria-busy`), disabled |
| **Button secondary / quiet** | `.btn-secondary`, `.btn-quiet` | same |
| **Google button** | `.gbtn` | default, active |
| **Tier row** | Price in JetBrains Mono, all-in format `GH¢\u00a0250.00`, "Prices include all fees" subline (D-94) | default, sold out (muted), selected |
| **Bottom sheet** | `.sheet` + `.scrim` | open/close, focus trap, return focus to opener, `overscroll-behavior: contain`; at `≥768` show note "becomes dialog in product screens" |
| **Toast** (minimal) | `.toast`, `role=status` | sample success toast |
| **Field + inline error** | `.field`, `role=alert` on error | focus ring 2px ink, error border `#9C1C14` |

**Design-system page route:** `/design-system` (staging only — **middleware returns 404 in production** until owner removes the guard).

**Screens referenced (for later slices, not built in Slice 0):** a1 sign-in sheet, b1 tier list, s04 checkout panel uses same tier row + sheet patterns.

**Acceptance criteria:**

1. Page loads without horizontal scroll at 320px and 430px width.
2. Tap targets ≥44px on interactive controls (ax2).
3. Inputs use **16px** font size (no iOS zoom).
4. Owner can screenshot light + dark sheet states on iPhone Safari.

**Tests (04):**

- Playwright **optional smoke** in Slice 0: one test opens `/design-system` at 390px viewport, asserts primary button and sheet open (can live in `e2e/design-system.spec.ts`).
- axe-core: no serious contrast failures on design-system page.

**Agent 06** may refine CSS; Slice 0 must not block on Figma (behind per D-166).

---

## 7. Data model — foundations tables

SPEC §5.2 is the sketch; Slice 0 creates **tables, enums, indexes, RLS policies, and minimal columns** needed for auth, auditing, messaging infrastructure, and cross-organiser isolation. Domain logic columns for checkout/QR/payouts may be **nullable or defaulted** until later slices.

### 7.1 Naming note (D-167 / S11)

- **`ticket_transfers`** — buyer sends a ticket to a friend (Slice 2+).
- **`payout_transfers`** — Paystack Transfer attempts to organisers (Slice 4+).

Never alias one as `transfers`.

### 7.2 Tables in Slice 0

Create all rows below with **RLS enabled** and **policies**. Empty business logic is OK; **no money-moving functions** until Slice 1.

| Table | Foundations scope |
|-------|-------------------|
| `profiles` | Links to `auth.users`; role flags (`buyer`, `organiser`, `admin`); display name; phone (nullable until a3); `appearance` enum; created_at |
| `organizers` | Owner profile_id, slug, display name, status |
| `organizer_members` | organiser_id, profile_id, role (`owner`, `cohost`) |
| `organizer_verifications` | Stub columns for Ghana Card / verified_at (null in Slice 0) |
| `organizer_identities` | Unique constraints scaffolding (ghana_card_hash, payout_account_fingerprint) per D-161 |
| `payout_accounts` | Stub for Slice 4 |
| `events` | Minimal: organiser_id, title, slug, status `draft`, capacity, starts_at, `fixed_qr` default false, `payout_mode` default `hold_transfer` |
| `ticket_tiers` | Stub FK to events |
| `ticket_holds`, `orders`, `order_items`, `payments` | Stub for Slice 1; RLS still prevents cross-organiser reads |
| `tickets`, `ticket_scans` | Stub for Slice 2–3 |
| `ticket_transfers` | Empty structure for Slice 2 |
| `gate_links`, `gate_locks` | Stub for Slice 3 |
| `ledger_accounts`, `ledger_entries` | Stub for Slice 4 |
| `payout_holds`, `payouts`, `payout_transfers` | Stub for Slice 4; **`payout_transfers` must exist** for D-157 approval URL design |
| `refunds`, `refund_items`, `organizer_debts` | Stub |
| `coupons`, `promoter_links`, `featured_slots`, `waitlist_entries` | Stub |
| `cohost_roles`, `date_changes` | Stub |
| `passkeys`, `stepup_tokens` | Stub for step-up auth (Slice 1+) |
| `wa_chat_state`, `free_pack_usage`, `organizer_free_ticket_packs` | Stub |
| `inbox_events` | provider, provider_event_id **unique**, payload jsonb, status, received_at |
| `outbox_messages` | channel, template_id, payload, status, tries, next_try_at, lease_owner, lease_expires_at |
| `rate_limits` | key, action, window_start, count |
| `audit_log` | actor_id, actor_type (`user`, `system`), action, resource, metadata jsonb (no PII in metadata for Slice 0 tests) |
| `reports` | Stub |
| `worker_heartbeats` | **Slice 0 only:** received_at, source (`minute_worker`), optional json metadata |

**Enums (create in migration):** `user_role`, `organizer_member_role`, `event_status`, `payout_mode` (`hold_transfer`, `split_next_day`), `inbox_status`, `outbox_status`.

**Postgres extensions:** `pgcrypto`, `pg_cron`, `pg_net` (enable on staging via owner dashboard if not default).

**Acceptance criteria:**

1. Every table in §7.2 exists in staging with RLS **ON**.
2. `service_role` bypasses RLS; **authenticated** and **anon** policies follow least privilege.
3. Seed inserts **two Example organisers** with one event each; no real PII.

---

## 8. Row-level security and test suite

**Principles (SPEC §5.1, §11.1, D-11):**

- Organisers read/write only rows for their `organizer_id` (via `organizer_members` or ownership).
- Buyers read only their own `profiles`, `orders`, `tickets` (when populated).
- Admin: **owner allow-list** only at launch (D-47) — policies check `profiles.is_platform_owner` or separate `admin_allowlist` table keyed by profile_id (exact mechanism in implementation PR; spec requires **deny-by-default** for admin routes at DB level where possible).
- Gate staff: no Supabase auth in Slice 0 policies beyond stub `gate_links` (Slice 3 tightens).
- **Anon:** no access to organiser or buyer private tables except public event fields if exposed later via view (Slice 0 may omit public views; direct table access denied).

**RLS tests (04 writes, must pass in CI):**

| Test id | Scenario | Expect |
|---------|----------|--------|
| RLS-01 | User A (organiser) `select` on User B's `events` | 0 rows |
| RLS-02 | User A `insert` event with `organizer_id` = B | denied |
| RLS-03 | Co-host on A cannot `select` B's `orders` | 0 rows |
| RLS-04 | Buyer C cannot `select` organiser financial stubs (`payouts`, `payout_transfers`) | denied |
| RLS-05 | Anon cannot `select` `inbox_events` / `outbox_messages` | denied |
| RLS-06 | Organiser A cannot `update` B's `profiles` | denied |
| RLS-07 | `audit_log` insert only via security definer function or service role | authenticated direct insert denied |

Implementation pattern: Supabase test harness with JWT fixtures for user A/B/C, or pgTAP with `set local role`.

**Acceptance criteria:** full suite green on staging after merge; documented in `supabase/tests/README.md`.

---

## 9. Authentication (all roles)

**Buyer & organiser (D-66, D-86, D-97):**

1. **Continue with Google** (Supabase Auth OAuth).
2. **Email:** 6-digit code + one-click magic link in same email (10 min, single use); `a2l` cross-browser prompt behaviour in Slice 1 — Slice 0 implements code path + link path stubs.
3. **WhatsApp code:** `a2w` — outbound via outbox in Slice 1; Slice 0 may log outbox row without sending.
4. **Passkey / password:** under "More options" only; never primary (D-86).

**New user → a3** (profile + phone); **returning → redirect to `returnTo`** stored in session (cookie).

**Organiser:** same auth identity; `organizers` row created when user completes organiser onboarding (Slice 1); Slice 0 allows manual seed organiser linked to profile.

**Admin (D-47, D-89):**

- Google sign-in then **second step**: authenticator app (TOTP, **aal2**) with enrol + verify screens (Slice 0); passkey/recovery UI later (D-89). **Email/WhatsApp codes must not satisfy admin.**
- Allow-list: only owner profile(s) seeded by owner email — **no self-serve admin**.

**Gate staff (D-120):** personal link + OTP in Slice 3; Slice 0 stores `gate_links` table only.

**Security (Slice 0):**

- Sign-in link tokens: ≥128 bits, single-use, `Referrer-Policy: no-referrer` on app layout (D-167/S30).
- **Tap-to-sign-in** interstitial for magic links (S30) — route stub acceptable in Slice 0 with acceptance test on HTML meta tag.

**Acceptance criteria:**

1. Google sign-in works on staging for a test user.
2. Email code flow creates session (Resend test API).
3. Non-allow-listed user cannot access `/admin` routes (404 or redirect).
4. Session persists across refresh; sign-out clears cookies.

**Tests (04):**

- API/integration: email code invalid → warm error copy (not "422").
- RLS: admin allow-list enforced on `audit_log` read.

---

## 10. Inbox, outbox, and minute worker

**Pattern (D-13, D-62, §6.3):**

- **`inbox_events`:** insert on webhook receipt (Slice 1+); Slice 0 table only.
- **`outbox_messages`:** lease-based send with `lease_owner`, `lease_expires_at`, `tries`, `next_try_at`.
- **Worker (Slice 0):** every minute:
  1. Validate `CRON_SECRET`.
  2. Insert `worker_heartbeats`.
  3. Optionally sweep expired outbox leases (no-op send).
  4. Return 200 JSON `{ "ok": true, "heartbeatId": "..." }`.

**Idempotency:** inbox unique on `(provider, provider_event_id)`; outbox consumer must handle duplicate worker invocations without duplicate heartbeats breaking tests (use idempotent insert or ignore conflict).

**Acceptance criteria:**

1. Within 3 minutes of deploy to staging, at least **3 heartbeats** appear.
2. Request without secret returns **401**.
3. pg_cron job visible in Supabase dashboard (owner verifies).

**Tests (04):**

- Integration test hitting `/api/internal/minute-worker` with wrong secret → 401.
- SQL test: outbox lease columns exist and check constraint on status enum.

---

## 11. Observability — PostHog and Sentry

**D-17, §9.2, D-167/S30:**

- **PostHog EU** project; **consent banner** before first capture (essential reject = no analytics).
- **Sentry** free tier; same consent gate for error reporting (or errors only after consent — **uncertain:** some teams always send errors; default = **no PII, strip query tokens, no session replay with inputs** until owner confirms).
- **Never send:** name, phone, email, Ghana Card, backup codes, magic-link tokens.
- **URL sanitization:** strip query params matching `/token|code|magic|session|t=/i` before `capture` and Sentry `beforeSend`.
- PostHog project setting: **$0 spend limit** (D-17).

**Acceptance criteria:**

1. With consent declined, PostHog `capture` not called (mock in unit test).
2. With consent granted, `$pageview` fires on design-system with sanitized URL.
3. Sentry test error from staging contains no email-like fields.

**Tests (04):** `sanitize-url.test.ts`; optional e2e mock PostHog network.

---

## 12. Rate limiting and error messaging

**Rate limits (D-18, §9.2):**

- Helper: `checkRateLimit({ key, action, limit, windowSeconds })` using `rate_limits` table (upsert + increment in transaction).
- Response shape: HTTP **429**, body `{ "message": "...", "retryAfterSeconds": N }`, header `Retry-After`.
- Slice 0 wires helper only; domain actions (OTP send, etc.) attach in Slice 1.

**Error style (SPEC §10 voice, COMPONENTS.md):**

- User-facing strings: warm, short, plain English Ghana-friendly tone.
- **Never** show HTTP status codes or "Error 422" to users.
- Map internal `AppError` codes to copy; log technical detail server-side only (Sentry breadcrumb without PII).

**Examples:**

| Internal | User sees |
|----------|-----------|
| `RATE_LIMITED` | "Too many tries. Wait a moment, then try again." |
| `UNAUTHORIZED` | "Please sign in to continue." |
| `NOT_FOUND` | "We couldn't find that page." |

**Acceptance criteria:**

1. Documented copy table in `src/lib/errors/catalog.ts` (or equivalent).
2. API route demo `/api/health` returns 200; demo rate-limit route returns 429 after threshold in test.

**Tests (04):** unit tests for catalog; integration test for 429 JSON shape.

---

## 13. Security notes (Slice 0)

| Threat | Mitigation in Slice 0 |
|--------|------------------------|
| Cross-organiser IDOR | RLS suite §8 |
| Secret leakage | CI secrets-scan; no values in spec |
| Cron endpoint abuse | `CRON_SECRET` required |
| Analytics PII | Consent + URL strip |
| Admin surface | Allow-list + second factor gate |
| Staging open to internet | Cloudflare Access (**uncertain** — owner setup) |

**D-156 / Ed25519:** not implemented in Slice 0; note for spec 003.

**D-157 Transfer approval:** `payout_transfers` table exists; HTTP handler in Slice 4.

---

## 14. Secret names (values never in repo)

Set per environment on **Cloudflare Worker** (and local `.env.local` gitignored):

| Name | Purpose |
|------|---------|
| `SUPABASE_URL` | Project URL (also public prefix var) |
| `SUPABASE_ANON_KEY` | Client key (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server/worker only; staging value for agents |
| `CRON_SECRET` | Minute worker auth |
| `RESEND_API_KEY` | Email (Slice 1+) |
| `MYTICKET_PAYSTACK_SECRET_KEY` | Test on staging; **live never on staging** (D-157) |
| `PAYSTACK_PUBLIC_KEY` | Client checkout |
| `MYTICKET_WHATSAPP_ACCESS_TOKEN` | Meta API |
| `MYTICKET_WHATSAPP_APP_SECRET` | Webhook HMAC |
| `MYTICKET_WHATSAPP_PHONE_NUMBER_ID` | Sender |
| `MYTICKET_WHATSAPP_VERIFY_TOKEN` | Webhook verify |
| `MYTICKET_WHATSAPP_TEST_ALLOWLIST` | Comma-separated E.164 for staging |
| Meta app id `2324112311765572` | My Ticket's Meta app (D-197). A constant, not an env read. |
| `TURNSTILE_SECRET_KEY` | Bot check (Slice 1+) |
| `OPENAI_API_KEY` | Moderation (Slice 1+) |
| `TICKET_SIGNING_PRIVATE_KEY` | Ed25519 server key (Slice 2+) |
| `GOOGLE_OAUTH_CLIENT_SECRET` | If not solely via Supabase dashboard |
| `SENTRY_DSN` | May be semi-public |
| `POSTHOG_API_KEY` | Project key |

Supabase **Auth** Google provider configured in Supabase dashboard (not necessarily a Worker secret).

---

## 15. Owner actions (accounts and setup)

Before builders finish Slice 0 implementation PRs:

1. **GitHub:** `myticket-gh` org repo access; branch protection on `spec/master-spec` (§3).
2. **Supabase:** create **staging** and **prod** projects (London); enable `pg_cron` + `pg_net`; provide `SUPABASE_*` keys to secure store (not chat).
3. **Cloudflare:** account with **Workers Paid** (D-163); create staging Worker; set secrets; optional Access on previews.
4. **Google Cloud:** OAuth consent for Supabase Google sign-in (test users OK).
5. **Resend:** account + test domain (Slice 1 email; optional in Slice 0 for auth email).
6. **PostHog EU:** project + key; spending limit $0.
7. **Sentry:** project + DSN.
8. **Meta WhatsApp:** test app credentials (D-62) when testing WhatsApp code path — can slip to Slice 1 if email-only auth suffices for Slice 0 demo.
9. Confirm **design/** folder in repo is acceptable (D-166 already present).

**Not required for Slice 0:** Paystack live, business registration, Apple Developer (D-164 is Slice 2), production deploy.

---

## 16. Open and uncertain items

| Item | Notes |
|------|--------|
| OpenNext vs vinext | Benchmark in implementation PR |
| Cloudflare Access on previews | Recommended; owner configures |
| Sentry without consent vs errors-only | Confirm with owner |
| Supabase pg_net egress IPs for Paystack IP whitelist | D-157 deferred |
| Ed25519 WebCrypto on older iPhone Safari | D-156 — spec 003 |
| Minimum bank payout amount | N5 open in §16 |
| `gate_links` RLS without auth user | Final model in spec 005 |
| Drizzle migration vs hand-written SQL for RLS policies | Policies may remain raw SQL in migrations |

---

## 17. Screens and flows (reference)

Slice 0 **does not** implement product screens. This maps what foundations unblock:

| Area | Screen ids (v13.1) | Slice |
|------|------------------|-------|
| Sign-in | a1, a2, a2w, a2l, a3, a5 | 0 (auth shell) |
| Design system | internal `/design-system` | 0 |
| Event / checkout | b1, s03–s06 | 1 |
| QR ticket | s07, tk* | 2 |
| Scanner | s12, sc* | 3 |
| Admin auth | ad1, ad1b, ad1c | 0 (gate) |

**FLOW-MAP.md:** no new dead ends introduced; full flow coverage remains per later specs.

---

## 18. Approval

**Owner:** approve this spec in the PR review (or written message to PM) before any `cursor/*` implementation branch for Slice 0 code.

**Next agents after approval:**

- **06** — implement tokens/components per §6.
- **04** — failing tests per §3, §6, §8–§12.
- **02/03** — parallel implementation against this spec.

---

*End of spec 001.*