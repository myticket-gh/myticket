# 063a: Account menu, settings, profile, appearance, saved events, log out, blocked organisers and feedback

Repo myticket-gh/myticket. Branch `build/063a-account-profile-settings`, off `build/001-foundations` (58db5a7). One PR into `build/001-foundations`. Do not merge it, and do not apply migrations to any hosted database. I review and merge.

Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build the signed-in account menu, Settings, edit name, Appearance picker, Saved events and its empty state, log out confirmation, signed-out Discover, blocked organisers and send feedback, matching the approved frames exactly. The approved designs are the spec, followed exactly. In scope: 22 frame ids, including 2 dark reference copies.

Not in this batch: 063b (phone and email change, Confirm it's you, password, remove a sign-in method, delete account); a12 (built); sign-in screens (060a).

## Frames

Approved PNGs are in `design/approved/` on this branch, as `<id>-light.png` and `<id>-dark.png`.

| Frame | What | CSS height: phone / desktop | Planned live route |
|---|---|---|---|
| a5, a5-dt | Account menu · signed in (sheet on phone, dropdown on desktop) | 844 / 3173 | / (menu open) |
| a8, a8-dt | Saved events | 844 / 1210 | /account/saved |
| es2, es2-dt | Empty · Saved (none) | 844 / 980 | /account/saved (empty) |
| a9, a9-dt | Settings · profile, sign-in methods, reminders | 844 / 1749 | /account/settings |
| a9-dk | Dark reference copy of a9 | 844 | same as a9 dark |
| nm1, nm1-dt | Account · edit name | 844 / 900 | /account/name |
| ap1, ap1-dt | Appearance picker · System / Light / Dark (over a9) | 844 / 1697 | /account/settings (appearance open) |
| ap1-dk | Dark reference copy of ap1 | 844 | same as ap1 dark |
| a10, a10-dt | Log out · confirmation (dialog over a9) | 844 / 1143 | /account/settings (log out open) |
| a11, a11-dt | Signed out · back to Discover, with toast | 844 / 3173 | / (after log out) |
| bo1, bo1-dt | Blocked organisers (from a9) | 844 / 900 | /account/blocked |
| fb1, fb1-dt | Send feedback (from a9) | 844 / 1030 | /account/feedback |

The planned rows are already in `design/frame-map.json` and `scripts/sbs/frames.json`. Create the `/preview/g1/<id>` previews with the sample data drawn in the frames, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route.

a5 sits over the homepage, and a11 is the homepage signed out. Build them in your own preview and account components; do not edit `HomeScreen`, `SiteHeader` or `SiteFooter`. Do not build the prototype browser strip or status bar. Follow the phone back arrows and close X.

## Backend

- `profiles` has `display_name`, `phone` and `appearance` (default 'system'), but no reminder columns. Users can update their own row.
- Appearance is saved on the device only (`src/lib/ui/appearance.ts`); D-69 also saves it on the account when signed in.
- Saved events live in `localStorage` (`myticket-saved-event:<slug>`). Blocked organisers are kept per event in `sessionStorage` by the report flow (b9). There is no saved-events, blocked-organisers or feedback table, and no upload bucket.

Write one migration, `supabase/migrations/20261216000300_account_profile_settings.sql`:
- `saved_events` (profile_id, event_id, created_at; primary key (profile_id, event_id)), own-rows RLS, `set_saved_event(p_event_id, p_saved)` and `list_saved_events()` returning the a8 card data (poster, date, title, venue, city, all-in price, sold out).
- `profiles`: add `email_reminders`, `whatsapp_reminders`, `daily_sales_email` (boolean, default true, D-51), plus `set_account_appearance(p_appearance)` and `set_reminder_prefs(...)` for the caller's own row.
- `blocked_organisers` (profile_id, organizer_id, source, created_at), own-rows RLS, `list_blocked_organisers()` and `unblock_organiser(p_organizer_id)`. bo1 shows the organiser name, "Blocked 12 Nov from a report" and Unblock.
- `feedback_messages` (profile_id, topic idea / broke / other, message, screenshot_path, created_at), no client access, `submit_feedback(...)`.
- Name: nm1 saves `display_name` (2 to 80 characters) through your own server action. Log out: `supabase.auth.signOut()`, then a11 with its toast.
- Security-definer functions use `search_path = ''` and are revoked from `public`.

**DB tests** in `supabase/tests/database/`: call every new function as the owner, another signed-in user and anon, including saving twice, unblocking someone not blocked, bad appearance values and empty feedback.

The a5 counts ("2 upcoming", "4") and reminder sending are not in this batch. Show real counts where the data exists; list gaps. Do not fake saved state.

## Rulings

- A frame beats DECISIONS.md, which beats skills (D-228).
- Light theme: neutral grey (#F7F7F7 page, white cards with an #E2E2E2 border, #EFEFEF secondary), never cream.
- Light inputs use a warm-grey #8C8170 1.5px ring, unfocused in shots, as drawn.
- Inter for headings, the wordmark, emails, phone numbers and dates. No monospace for values.
- Button pills about 56px CSS, labels bold about 19–20px. Primary buttons stay black in both themes, unless a frame draws otherwise; say so if it does.
- Bottom docks have a full-width 1px divider above them.
- `SiteHeader` and `SiteFooter` stay untouched.
- Appearance: System / Light / Dark, System by default (D-69).
- Every screen works at all sizes, in light and dark. Cloudflare free plan only. Tap targets 44 px or more. No new dependencies without saying why.
- No "Example" labels (D-208). No SokoChat keys; only MYTICKET_* env names (existing Supabase client names stay). Staging Supabase only (qpomuthjhpjivauuvjso); never touch Supabase prod.
- For any non-frame reference, give its exact page URL and use Firecrawl on that page. The frames still win.

## Decided (project lead, 2026-12-15)

- The live header has no account avatar. Build a5 in previews and as a component; add no header entry in this batch.
- a9-dk has no "Add a passkey" row, and ap1-dk says "now Dark" where ap1 dark says "now Light". Match a9 and ap1 (light and dark); the -dk copies are references (D-212), mapped like the a6-dk row (`light` and `dark` both point at the -dk file).
- Phone a9, a5 and ap1 are 844 tall and cut off lower rows. Match the 844 viewport as drawn; the desktop twins show the full page.
- The daily sales email toggle shows only for organisers, as drawn on desktop.
- Feedback screenshot: draw the control and store the feedback without a file until storage is decided.

## Proof required

- Step-by-step screenshots of the live routes (menu, settings, name save, appearance, saved, empty saved, log out, signed out, blocked organisers, unblock, feedback), phone and desktop, light and dark.
- `npm run sbs -- --ids <all 22 ids> --themes light,dark`: same-size side-by-sides of every id, phone and desktop, light and dark, from the final head, under `artifacts/sbs/`. Check each by eye; MAE scores do not prove a match.
- DB test output with exit codes.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check), with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No video.

## Out of scope: do not touch

- 063b files: `src/app/account/{phone,email,secure,password,delete,confirm}/**`, `src/components/account/security/**`, `src/styles/account-security.css`, migration 20261216000400.
- 060a auth code (`src/app/auth/**`, `src/components/auth/**`, `src/lib/auth/**`), `src/lib/ui/appearance.ts`, `src/components/ui/*`, the event page save button, the b9 report flow.
- `scripts/design-check.mjs`, `scripts/sbs/**` (except frame rows), `.github/workflows/ci.yml`.
- Transfers (062), organiser files, payments, payouts, Supabase prod.

Shared with 063b: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep identical), and `src/app/preview/g1/[state]/page.tsx` (dispatch lines only, to your own `src/components/account/AccountPreview.tsx`). Put new styles in `src/styles/account.css`, pages in `src/app/account/`, components in `src/components/account/`.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, supabase, supabase-postgres-best-practices, mobile-native, modal-and-overlay-patterns, wcag-accessibility, ui-ux-pro-max, security-audit, verification-before-completion, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, open questions, and skills used, one line each. Say which previews and live routes render each frame, list new functions and DB tests, and list backend gaps.
