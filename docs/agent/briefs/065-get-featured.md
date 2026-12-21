# Brief 065 — Organiser: Get featured (10 frames)

Base: `build/001-foundations` (after PR #48 & PR #49). Branch: `build/065-get-featured`.
Migration version reserved for this PR: **`20261216000600_featured_slots.sql`** (do not reuse any other version; do **not** apply to staging or prod).

## Approved frames (10 ids, 20 PNGs under `design/approved/`)
Frames beat `DECISIONS.md`, which beats skills (D-228). Match every approved PNG in light and dark, phone (`390`) and desktop (`1440`):

1. `fe1` / `fe1-dt` — Get featured · pick a placement (`Accra homepage GH₵ 100.00/day`, `Top of a category GH₵ 40.00/day`, `All 4 cities GH₵ 250.00/day`; 3 slots/day rule, 1.95% Payment fee note, 2-hour review & refund note; `See preview` CTA).
2. `fe2` / `fe2-dt` — Get featured · preview how it looks (Featured badge card preview, note that poster/title come from event page, `Change placement` + `Pick dates`).
3. `p1` / `p1-dt` — Get featured · pick dates and pay (event header pill, `LAUNCH PRICES` tag, placement radios, duration presets `3 days` / `7 days` / `Until event · 20 days`, interactive month calendar showing Open, `1 left` / `2 left` almost full, `Full` disabled, `• Event day`, selected run summary, card preview, fee breakdown `GH₵ 700.00` + `Payment fee (1.95%) GH₵ 13.92` = `GH₵ 713.92`, verified-organiser & cancellation-refund note, `Pay GH₵ 713.92 with MoMo` CTA).
4. `fe3` / `fe3-dt` — Payment received receipt (green check badge, 2-hour review copy, placement/dates/paid-with/receipt `FT-2Q8M`/subtotal/fee/total table, refund note, `Download receipt` + `My featured slots`).
5. `fe4` / `fe4-dt` — Featured slots (`NOW` Active with days left & views, `COMING UP` Scheduled + Waiting for review, `PAST` Ended + Not approved with refusal reason & refund note; `Get featured` CTA).

## Scope & backend
- **Database (`supabase/migrations/20261216000600_featured_slots.sql`):**
  - Extend existing stub `public.featured_slots` (currently only `id, event_id, created_at`) with columns needed for placement (`accra_homepage`, `category_top`, `all_cities`), city/category scope, `start_date`, `end_date`, `days_count`, `daily_rate_pesewas`, `subtotal_pesewas`, `payment_fee_pesewas`, `total_pesewas`, `status` (`pending_payment`, `waiting_review`, `scheduled`, `active`, `ended`, `refused`, `refunded`), `refusal_reason`, `receipt_code` (e.g. `FT-XXXX`), `payment_method_label`, `paystack_reference`, `views_count`, `paid_at`, `reviewed_at`, `updated_at`.
  - Enforce 3-slot daily capacity per city (counting `all_cities` slots against each city's 3-slot cap) via a helper/RPC `featured_day_availability(p_placement, p_city, p_category, p_month_start, p_month_end)` and server-side check on booking creation.
  - RLS: organiser members can select/insert slots for their own organiser's events; anon cannot read/write internal booking rows or call organiser-only RPCs (`revoke execute ... from anon, public`); include `db-rls` test coverage.
- **Routes & API:**
  - Live routes under `/organizer/events/[id]/featured` (placement, preview, dates & pay steps), `/organizer/featured` (`My featured slots`), and `/organizer/featured/[receiptCode]` (receipt + printable/downloadable receipt). Wire links from `/organizer` / event manage page and footer `Get featured` where appropriate.
  - Paystack MoMo payment init/verify endpoint reusing the repo's existing Paystack pattern (honest test-mode flow; never charge real money or turn on payouts).
  - Previews at `/preview/g1/<id>` for all 10 frame ids (`fe1, fe1-dt, fe2, fe2-dt, p1, p1-dt, fe3, fe3-dt, fe4, fe4-dt`) using a dedicated `FeaturedPreview.tsx` + dedicated stylesheet (do not edit shared `SiteHeader.tsx`, `SiteFooter.tsx`, or `src/components/ui/*`).
  - Remove `"planned": true` from the 10 rows in `design/frame-map.json` and `scripts/sbs/frames.json` once built (keep both files identical).

## Skills (guide, not rulebook — report which you used)
Read and weigh `.cursor/skills/` relevant to this task: `ui-ux-pro-max`, `supabase-postgres-best-practices`, `nextjs-best-practices`, `mobile-native`, `wcag-accessibility`, `verification-before-completion`. If a skill conflicts with an approved frame or `DECISIONS.md`, follow the approved frame / `DECISIONS.md` and note it in your report.

## Proof & exit criteria
- Shoot all **20 side-by-sides** (`10 ids × light & dark`) from the **final head** and commit them under `artifacts/sbs/sbs-<id>-<theme>.png` (verify zero blank BUILD halves).
- Open a PR against `build/001-foundations`. Wait until **both** push and PR CI runs are **9/9 green** (`secrets-scan`, `env-names`, `lint`, `typecheck`, `unit`, `build`, `db-rls`, `db-drift`, `e2e`).
- Do **not** merge the PR and do **not** apply the migration. Report PR URL, final head sha, CI run URLs, skills used, and any decisions.
