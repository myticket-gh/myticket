# My Ticket — pre-audit handoff

Prepared 2026-12-22 (Africa/Accra, UTC+0). This handoff adds no feature, screen or refactor changes. The only files added are `audit/static-checks.txt` and this file.

## 1. Repo path, refs and local run commands

**Repo path on this machine:** `/tmp/mtr` (remote `https://github.com/myticket-gh/myticket`)

| Ref | Commit | Notes |
|---|---|---|
| `build/001-foundations` | `6c4789fa194e31b4d915da1b75844171519f12b6` | Integration branch. Head is "Merge pull request #60". Left untouched. |
| tag `pre-audit-baseline` (annotated) | `6c4789fa194e31b4d915da1b75844171519f12b6` | Pinned to the clean pre-audit code commit. Tag object `4c61d7524e099b4b4185e0c8771c339691ba28c5`. |
| `audit/baseline` | `931ea9cefb997b1778835568919409d4ca82e6cd` (audit files added); branch tip may be one small docs commit later, see `git rev-parse audit/baseline` | `6c4789fa` plus the commit adding `audit/static-checks.txt` and `audit/HANDOFF.md` |
| `staging` | same as `audit/baseline` | Fast-forwarded to match `audit/baseline`. |

Stack: Next.js 15.5.29 (App Router), React 19, TypeScript, deployed to Cloudflare Workers through `@opennextjs/cloudflare` (`wrangler.jsonc`, worker `myticket-staging`, entry `cloudflare/worker.mjs`). Supabase Postgres with Drizzle schema (`src/lib/db/schema.ts`) and SQL migrations in `supabase/migrations/` (79 files). Vitest for unit tests, Playwright for e2e, pgTAP for DB/RLS tests.

### Commands (run from `/tmp/mtr`)

```bash
npm ci                       # install

# Dev server (http://localhost:3000). Copy .env.example to .env.local for real values.
# ENVIRONMENT=local with no SUPABASE_SERVICE_ROLE_KEY runs the in-memory "local preview" fixtures.
npm run dev

# Production build (Next) and the Cloudflare worker bundle
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-anon-key npm run build
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-anon-key npm run build:worker
npm start                    # next start

# Typecheck / lint / static checks
npm run typecheck            # tsc --noEmit
npm run lint                 # eslint src tests
npm run check:suppressions   # no new eslint-disable / ts-ignore / explicit any
npm run db:check             # drizzle-kit check

# Vitest unit tests (tests/unit/**). Needs a local Postgres on 127.0.0.1:5432 as user postgres (trust auth).
# Run with a clean env: provider secrets in the shell (Google Wallet, Turnstile, Paystack) make 8 tests fail.
env -u GOOGLE_WALLET_ISSUER_ID -u GOOGLE_WALLET_SERVICE_ACCOUNT_JSON -u TURNSTILE_SECRET_KEY \
  CI=true DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres npx vitest run tests/unit/
# package script: npm run test:unit   (same include; vitest.config.ts sets fileParallelism: false)

# Playwright e2e (e2e/). Needs local Postgres on 5432 and a prior npm run build.
# Starts next start on 3100, the public-event mock on 54321 and the remote-event server on 3101/3102.
npx playwright install chromium webkit
npm run build && npm run test:e2e          # playwright.config.ts; chromium + webkit-iphone
npx playwright test -c playwright.turnstile.config.ts   # real Turnstile widget with Cloudflare test keys

# pgTAP DB/RLS tests (supabase/tests/database/, 27 files). Needs Docker (or Podman) for the local Supabase stack.
supabase start -x studio,imgproxy,mailpit,vector,edge-runtime
supabase db reset            # applies migrations + supabase/seed.sql
npm run test:db-rls          # supabase test db
npm run db:drift             # drizzle-kit check + tracked tables exist on local Supabase Postgres (127.0.0.1:54322)

# Visual proof (browser screenshots, not static checks)
npm run sbs -- --ids s06,tk5-dt --themes light,dark
npm run design-check
```

CI (`.github/workflows/ci.yml`) runs: secrets-scan, env-names, lint + check:suppressions, typecheck, unit, build + build:worker, db-rls (pgTAP), db-drift, e2e + sbs + design-check.

## 2. Completed screens/routes vs half-finished flows

### Organiser restyle batches just merged into `build/001-foundations`

| PR | Branch | Merge commit | Routes/styles changed (from the merge diff) |
|---|---|---|---|
| #57 | `build/070-restyle-organiser-create-tools` | `78b040c2` | `/organizer/events/new`, `/organizer/events/new/free`, `/organizer/events/[id]`, `/organizer/events/[id]/coupons`, `.../coupons/new`, `.../coupons/[code]`, `.../gate`, `.../hosts`, `.../packs`; `src/styles/organiser-tools.css` |
| #58 | `build/071-restyle-organiser-manage` | `b5b47518` | `/organizer`, `/organizer/events`, `/organizer/events/[id]`, `.../cancel`, `.../date`, `.../visibility`; `src/styles/organiser-hub.css` |
| #59 | `build/072-restyle-org-payouts-limits` | `0b578c32` | `/organizer/get-paid`, `/organizer/limits`, `/organizer/payouts`, `/organizer/events/[id]/dashboard`, `.../limit`, `.../limit/sent`, `.../paused`; `src/styles/organiser-money.css` (`.om-*`) |
| #60 | `build/073-restyle-org-refunds-disputes` | `6c4789fa` | `/organizer/events/[id]/refunds`; `src/styles/organiser-money.css` (`.mn-*`) |

### Earlier completed screens (verified against `src/app/`)

- **Public / discovery:** `/` (home), `/search`, `/e/[slug]` (event page), `/hosts/[slug]`, `/featured`, `/s/[code]` (short link), `/help`, `/faqs`, `/contact`, `/pricing`, `/refunds`, `/terms`, `/privacy`, `/cookies`, `/report`.
- **Auth:** `/auth/sign-in`, `/auth/sign-in/more`, `/auth/sign-in/whatsapp`, `/auth/profile`, `/auth/profile/verify`, `/auth/passkey`, `/auth/callback`, `/tap-to-sign-in` (restyled in #56).
- **Buyer:** checkout `/c/[reference]`, `/c/[reference]/ticket`, `/c/[reference]/date-change`; `/tickets`, `/tickets/past`, `/tickets/[reference]/receipt` (+ `/pdf`), transfer flow `/tickets/[reference]/transfer`, `.../transfer/sent`, `.../transfer/cancelled`, `.../returned`; `/pass/[token]`; claim `/claim/[token]`, `/claim/[token]/code`, `/claim/used`; `/refund-details/[token]` (restyled confirmation/ticket, checkout/payment, transfers #47, date-change #55).
- **Account:** `/account/settings`, `/account/name`, `/account/email` (+ `/done`), `/account/phone` (+ `/done`), `/account/password`, `/account/confirm`, `/account/saved`, `/account/secure/[token]`, `/account/remove`, `/account/delete`, `/account/blocked`, `/account/feedback` (#48, #50).
- **Check-in / gate:** `/gate/[token]`, `/gate/example`, `/gate-scanner` (offline scanner; restyled in #55).
- **Organiser (other):** `/organizer/events/new/dates`, `/organizer/events/[id]/confirm`, `.../dates`, `.../featured`, `.../featured/dates`, `.../featured/preview`, `.../gate/roles`, `.../getting-in`, `.../guests`, `.../lineup`, `.../promoters`, `.../sales`, `.../share`, `.../ticket-qr`, `.../tickets`, `.../whatsapp`, `/organizer/featured`, `/organizer/featured/return`, `/organizer/featured/[receiptCode]`, `/organizer/payouts/change` (#52 Get featured, #45 coupons/hosts/create).
- **Admin:** `/admin`, `/admin/sign-in`, `/admin/mfa/enroll`, `/admin/mfa/verify`, `/admin/audit-log`, `/admin/debts`, `/admin/featured`, `/admin/featured/review`, `/admin/flagged-events`, `/admin/limits`, `/admin/payouts`, `/admin/refund-stops`, `/admin/refunds`, `/admin/reports`, `/admin/rules`, `/admin/sales-holds`, `/admin/staff`, `/admin/users`, `/admin/verifications`, `/admin/verifications/[id]` (#53, restyled in #54).
- **Preview-only frames:** `/preview/*` (cancel-event, components, date-change, date-choice, error-trigger, g1 states, money-owed, pay-back, payout-failed, payout-sent, refund-progress, refund-ticket, sales-paused-chat, sales-paused-debt). These render design frames for side-by-side proof. The layout only sets `noindex`; most preview pages have no environment gate. `/preview/error-trigger` and `/preview/sales-paused-chat` call `notFound()`. `/design-system` returns 404 in production (`src/middleware.ts`).

### Half-finished, stubbed or awaiting production activation

- **Live Paystack / payouts:** Paystack is test-mode only. `assertPaystackTestSecret` in `src/lib/payments/paystack.ts` refuses any secret that does not start with `sk_test_`, live keys included. Automatic payout release is off unless `PAYOUT_RELEASE_ENABLED` is `true`/`1` (`src/lib/payments/paystack-transfer-limits.ts`, `isPayoutReleaseEnabled`), and `AGENTS.md` says it stays off. Transfer limits (`MYTICKET_PAYSTACK_TRANSFER_*_MAX_PESOWAS`) use unverified defaults (D-168). Turning on payouts and production promotion need the owner.
- **Supabase production cutover:** not done. Agents work on staging only (`AGENTS.md`, `README.md`).
- **WhatsApp Business:** built against the Meta test setup. The sender allowlist is closed outside local dev unless `MYTICKET_WHATSAPP_TEST_ALLOWLIST` or `MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS` is set (`src/lib/whatsapp/guard.ts`). The public wa.me number is a placeholder until `MYTICKET_WHATSAPP_DISPLAY_NUMBER` is set (`src/lib/whatsapp/link.ts`). `MYTICKET_WHATSAPP_CHARGE_EMAIL` is a stand-in not yet agreed with Paystack (`.env.example`). Templates wait for the production domain (D-62).
- **Google Wallet / Apple Wallet:** `applePassReady()` always returns `false` (`src/lib/tickets/wallet.ts`), so Apple Wallet stays hidden. Google Wallet is offered only when `GOOGLE_WALLET_ISSUER_ID` and a service account are configured (`googleWalletConfigured()`). Live pass issuance is not activated.
- **Email (Resend):** when `RESEND_API_KEY`/`RESEND_FROM` are empty, ticket email and the refund-details link stay unsent (D-179). `REFUND_DETAILS_SEND_ENABLED` is the switch.
- **Poster upload:** the poster action always redirects with `poster-stub` ("File storage isn't configured, so a stand-in poster is shown instead") in `src/lib/organizer/actions.ts`.
- **Local payment stub:** with no Paystack secret in local, checkout uses `local-stub` mode with a "Mark test payment successful" button (`src/lib/checkout/server.ts`, `src/components/checkout/CheckoutPay.tsx`). The word "PAID" is accepted only locally (`paidWordAllowed`).
- **Known visual bug, held:** the sticky header covers the tk1 primary at 1024×600. `e2e/guardrails.spec.ts` marks it `test.fail` as expected, and `AGENTS.md` holds the header fix for a later batch.
- **Homepage:** the owner still gives the homepage a final look before sign-off.

## 3. Connected skills, MCP servers, env vars and quirks

### Repo skills (`.cursor/skills/`, 135 folders)
`.cursor/skills/README.md` describes the core set. Skills are a guide, not a rulebook: approved frames in `design/approved/` beat `docs/DECISIONS.md` (D-228), and decisions beat skills.

- **Design / UI:** ui-ux-pro-max, taste-skill, emil-design-eng, wcag-accessibility, mobile-native, apple-design, break-ui, repeated-component-alignment, modal-and-overlay-patterns, semantic-html-and-seo, awwwards-inspiration, pick-ui-library, prototype.
- **Motion:** animate, animation-performance, animation-vocabulary, choreograph, improve-animations, review-animations, remove-animations, find-animation-opportunities.
- **Engineering:** nextjs-best-practices, nextjs-on-cloudflare, workers-best-practices, typescript-best-practices, supabase, supabase-postgres-best-practices, payment-integration, security-audit, karpathy-guidelines, systematic-debugging, test-driven-development / tdd, ponytail (+ review/audit), verification-before-completion, verify-this, requesting-code-review, thermo-nuclear-review / thermos.
- **Cursor team kit:** check-compiler-errors, fix-ci, loop-on-ci, fix-merge-conflicts, get-pr-comments, new-branch-and-pr, review-and-ship, run-smoke-tests, make-pr-easy-to-review, deslop, control-cli, control-ui, verify-this, weekly-review, what-did-i-get-done, review-plugin-submission, create-plugin-scaffold, check-agent-compatibility, pr-review-canvas, cli-for-agents, cursor-sdk, docs-canvas.
- **Agent workflow / other:** the `principle-*` set, architect, arena, council, jury, swarm, orchestrate, how, why, bro, correct, interrogate, reflect, reframe, recall, teach, statechart, show-me-your-work, technical-writing, continual-learning, workflow-from-chats, claudex-loop, claudex-route, codex-build, codex-review, poteto-*, setup-pstack, sharpen, unslop, no-comments, no-prose, automate-me, benchmark-checklist, blast-radius, figure-it-out, formal/verification-skill creators, voice skills (add-dictation, add-read-aloud, add-voice, debug-voice), ask-sonner, make-bot-ui.
- Repo rules: `.cursor/rules/myticket.mdc`, `.cursor/rules/standing-build.mdc`, plus `AGENTS.md`.

### MCP servers used during development
Supabase (myticket project, staging), GitHub (cursor-github / myticket-gh), Vercel, Figma, Mobbin (design references), Firecrawl (reading reference pages' structure and styles), Sentry, PostHog, Playwright, Graphify.

### Env var names (names only, never values)
From `.env.example`:
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_SENTRY_DSN`, `ENVIRONMENT`, `MYTICKET_TRANSFER_TEST_CODES`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `SENTRY_DSN`, `POSTHOG_API_KEY`, `ADMIN_ALLOWLIST_EMAILS`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `MYTICKET_PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SITE_KEY`, `RESEND_API_KEY`, `RESEND_FROM`, `MYTICKET_WHATSAPP_ACCESS_TOKEN`, `MYTICKET_WHATSAPP_APP_SECRET`, `MYTICKET_WHATSAPP_PHONE_NUMBER_ID`, `MYTICKET_WHATSAPP_VERIFY_TOKEN`, `MYTICKET_WHATSAPP_TEST_ALLOWLIST`, `MYTICKET_WHATSAPP_ACCEPT_ALL_SENDERS`, `MYTICKET_WHATSAPP_DISPLAY_NUMBER`, `MYTICKET_WHATSAPP_CHARGE_EMAIL`, `MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS`, `MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS`, `MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS`, `PAYOUT_RELEASE_ENABLED`, `REFUND_DETAILS_SEND_ENABLED`, `TICKET_KEY_ENCRYPTION_KEYS`, `TICKET_KEY_ENCRYPTION_KID`.

Also read in code (`src/`, `cloudflare/`): `APP_ENV`, `APP_ORIGIN`, `APP_STAGING_ORIGIN`, `DATABASE_URL`, `SUPABASE_URL`, `GATE_SYNC_KEY`, `NODE_ENV`, `APPLE_WALLET_ENABLED`, `APPLE_WALLET_PASS_TYPE_ID`, `APPLE_WALLET_TEAM_ID`, `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON`, `GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY`.

### Known env / setup quirks
- **`MYTICKET_*` names only.** `src/lib/env/myticket.ts` is the only module that reads Paystack or WhatsApp env. It ignores legacy `PAYSTACK_*`, `WHATSAPP_*` and `META_*` names and logs them outside local. The CI `env-names` job fails on old names, and the `secrets-scan` job fails on `sk_live_` / `sb_secret_` patterns.
- **SokoChat key guard:** `AGENTS.md` says never use SokoChat keys (a different project on the same machine). Box secrets named `SOKOCHAT_*` must not be wired into My Ticket.
- **Environment resolution:** `appEnvironment()` in `src/lib/runtime-env.ts` reads `APP_ENV`, then `ENVIRONMENT`. Unset or unknown fails closed as production.
- **Staging vs prod Supabase:** only the staging project may be touched. Never touch production. The local Supabase config uses `project_id = "myticket-foundations"` (ports 54321 API / 54322 DB).
- **Paystack test lock:** only `sk_test_` secrets are accepted (`src/lib/payments/paystack.ts`).
- **Ticket wrapping keys:** staging and production refuse the published local stand-in key (`src/lib/tickets/keys.ts`).
- **Turnstile:** `wrangler.jsonc` sets Cloudflare's published always-pass test keys for the staging worker. `src/lib/turnstile/staging-keys.ts` inlines the site key only when `WORKERS_CI=1`. Local and GitHub builds keep the local bot-check stub.
- **Shell secrets on this box:** the agent box injects provider secrets (Google Wallet, Turnstile, Paystack, WhatsApp and others) into every shell. Unit tests that assume "not configured" then fail. Run tests with a clean environment (see section 1).
- **Playwright** deliberately unsets `SUPABASE_SERVICE_ROLE_KEY`, `MYTICKET_PAYSTACK_SECRET_KEY` and `TURNSTILE_SECRET_KEY` and sets `ENVIRONMENT=local`, so e2e runs against local preview fixtures plus the mock server `scripts/e2e-public-event-mock.mjs`.

## 4. Known fragile areas and temporary hacks

### `isLocalPreview()` and preview fixtures
`isLocalPreview()` (`src/lib/checkout/memory.ts:780`) is `appEnvironment() === "local" && !process.env.SUPABASE_SERVICE_ROLE_KEY`. When true, code uses the in-memory store and fixtures instead of Supabase. It is used in:
`src/app/admin/limits/page.tsx`, `src/app/api/admin/limit-request/route.ts`, `src/app/api/admin/name-check/route.ts`, `src/app/api/admin/payout-freeze/route.ts`, `src/app/api/admin/payout-release/route.ts`, `src/app/api/admin/payout-rules/route.ts`, `src/app/api/admin/refund-details-decision/route.ts`, `src/app/api/admin/refund-details-link/route.ts`, `src/app/api/admin/reports/route.ts`, `src/app/api/admin/sales-holds/route.ts`, `src/app/api/gate/example-sync/route.ts`, `src/app/api/organizer/gate/route.ts`, `src/app/api/paystack/webhook/route.ts`, `src/app/organizer/events/new/dates/page.tsx`, `src/app/organizer/get-paid/page.tsx`, `src/app/preview/sales-paused-chat/page.tsx`, `src/app/s/[code]/page.tsx`, `src/lib/admin/payout-controls.ts`, `src/lib/checkout/memory.ts`, `src/lib/checkout/server.ts`, `src/lib/contact/submit.ts`, `src/lib/events/load.ts`, `src/lib/featured/paid.ts`, `src/lib/featured/server.ts`, `src/lib/organizer/actions.ts`, `src/lib/organizer/live-frames.ts`, `src/lib/organizer/manage-data.ts`, `src/lib/organizer/money.ts`, `src/lib/organizer/setup-save.ts`, `src/lib/payments/refund-retry.ts`, `src/lib/reports/submit.ts`, `src/lib/sales/limits.ts`, `src/lib/tickets/cancel-registration.ts`, `src/lib/tickets/find.ts`, `src/lib/tickets/issue.ts`, `src/lib/tickets/mail.ts`, `src/lib/tickets/my-tickets-server.ts`, `src/lib/tickets/nudge.ts`, `src/lib/tickets/pass.ts`, `src/lib/tickets/transfer-actions.ts`, `src/lib/tickets/transfer-load.ts`, `src/lib/whatsapp/remote.ts`.

Related bypass: `src/middleware.ts` lets `/admin/limits` through when `ENVIRONMENT === "local"` and `SUPABASE_SERVICE_ROLE_KEY` is unset. Note that this check reads `ENVIRONMENT` directly, while `isLocalPreview()` goes through `appEnvironment()` (where `APP_ENV` wins). Setting only `APP_ENV` can make the two disagree.

Risk: a staging or production deploy missing `SUPABASE_SERVICE_ROLE_KEY` does not fall into preview, because the environment is not `local`. But any local-only run silently serves fixtures. Audit both paths.

### Paystack test locks and webhook verification
- `src/lib/payments/paystack.ts`: `assertPaystackTestSecret` refuses missing, live (`sk_live_`, built from parts to avoid the CI secrets scan) and non-test secrets. `verifyTransaction`/`verifyTransfer` are test-mode only.
- `src/lib/env/myticket.ts`: `readPaystackSecret` returns `local_stub` locally when unset, and `missing` (503 `config_missing`) outside local.
- `src/lib/payments/webhook.ts` and `src/app/api/paystack/webhook/route.ts`: HMAC-SHA512 `x-paystack-signature` check (`signaturesMatch`, timing-safe). In local preview, replay detection uses the in-memory `inbox` set, refunds call `chargeRefund`, and `apply_refund_event` / transfer handling are skipped. Outside preview, replay detection inserts into `inbox_events` (duplicate `23505` means replay). The webhook returns 503 when the secret is missing outside local.
- `src/app/api/paystack/transfer-approval/route.ts`: transfer approval endpoint.
- `src/lib/payments/paystack-transfer-limits.ts`: `PAYOUT_RELEASE_ENABLED` gate and unverified pesewa limits.
- `src/lib/whatsapp/signature.ts`, `src/app/api/whatsapp/webhook/route.ts`: WhatsApp webhook signature uses `MYTICKET_WHATSAPP_APP_SECRET`.

### CSS overrides and stylesheet quirks
- `src/styles/organiser-money.css` (2,304 lines) holds both restyle sets: 88 distinct `.om-*` classes from PR #59 (payouts/limits) and 65 distinct `.mn-*` classes from PR #60 (refunds/disputes). The `.mn-*` block starts around line 1241 with `.og-root:has(.mn-page)` layout rules. It was combined in merge `ea22cc6c` ("Merge origin/build/001-foundations into build/073-restyle-org-refunds-disputes"). It uses a mix of dark-mode selectors: `:root[data-theme="dark"]`, and `@media (prefers-color-scheme: dark)` with `:root:not([data-theme="light"])`. Check both theme mechanisms when auditing dark mode. It is imported by `src/components/organizer/money/MoneyFrame.tsx` and `src/components/organizer/money/Screens.tsx`.
- `src/app/globals.css` imports `tokens.css`, `components.css`, `shared.css`, `event.css`, `ticket.css`, `scanner.css`, `date-change.css`, `gate-frames.css`. Other stylesheets are imported per page or component, so cascade order depends on import order. `AGENTS.md`: "`home.css` loads after `ticket.css`. A ticket rule that must survive that order includes `.hm-root` in the selector."
- `!important` overrides: `src/styles/ticket.css` lines 195–197 (`.cf-receipt-note` display/margin/font-size) and 644–645 (`.backup-code` colour/margin); `src/styles/gate-frames.css` lines 335 and 337 (`.gf-resend` colour/margin).
- Hard-coded colours outside tokens appear in the organiser money dark rules (for example `#111111`/`#ffffff` for `.om-sent-back`) and network swatches (`#f5c518`, `#e10600`, `#1d4ed8`).

### Other fragile areas seen in checks
- **Lint warning:** `tests/unit/refund-details-016a-minute-route.test.ts:10` has an unused `_client` (warning only, exit 0).
- **npm audit:** 44 vulnerabilities (36 moderate, 6 high, 2 critical). High/critical advisories include `drizzle-orm <0.45.2`, `postcss <=8.5.22`, `tinypool <=2.1.1`, `ws 8.0.0 - 8.22.2`, `zod <4.6.6`. Nothing was upgraded, because this handoff makes no code changes.
- **Vitest DB tests** need a local Postgres on 5432 and create their own databases (`myticket_slice1`, `myticket_slice2`, `myticket_slice3`, `myticket_date_change`, `myticket_seed`, `myticket_stepup_ext`, `myticket_ticket_issue`). `vitest.config.ts` runs files serially because the DB files "drop public on one shared Postgres".
- **drizzle-kit check** writes an untracked `supabase/migrations/meta/_journal.json` as a side effect. It was removed after the check so the tree stayed clean.
- **DB drift / pgTAP** were not run in this handoff. They need the containerised local Supabase stack, which could not be brought up healthy here (see `audit/static-checks.txt`).
