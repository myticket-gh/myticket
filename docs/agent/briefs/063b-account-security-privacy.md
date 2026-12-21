# 063b: Change phone, change email, Confirm it's you, password, sign-in methods and delete account

Repo myticket-gh/myticket. Branch `build/063b-account-security-privacy`, off `build/001-foundations` (58db5a7). One PR into `build/001-foundations`. Do not merge it, and do not apply migrations to any hosted database. I review and merge.

Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build change phone (WhatsApp code, then email code), change email with Confirm it's you, the secure-account page, set a password, Confirm it's you before a passkey or password, remove a sign-in method and delete account, matching the approved frames exactly. The approved designs are the spec, followed exactly. In scope: 34 frame ids.

Not in this batch: 063a (account menu, Settings a9, name, appearance, saved events, log out, blocked organisers, feedback); real email or WhatsApp delivery.

## Frames

Approved PNGs are in `design/approved/` on this branch, as `<id>-light.png` and `<id>-dark.png`.

| Frame | What | CSS height: phone / desktop | Planned live route |
|---|---|---|---|
| ph1, ph1-dt | Change phone · new number | 844 / 900 | /account/phone |
| ph2, ph2-dt | Change phone · WhatsApp code to the new number (step 1 of 2) | 844 / 906 | /account/phone (step 1) |
| ph2e, ph2e-dt | Change phone · wrong WhatsApp code | 844 / 943 | /account/phone (step 1 error) |
| ph3, ph3-dt | Change phone · email code (step 2 of 2) | 844 / 910 | /account/phone (step 2) |
| ph3e, ph3e-dt | Change phone · wrong email code | 844 / 943 | /account/phone (step 2 error) |
| ph4, ph4-dt | Change phone · done, Settings with toast | 844 / 1697 | /account/settings (toast) |
| sx1e, sx1e-dt | Confirm it's you · email change (dialog over Settings) | 844 / 1697 | /account/email (confirm) |
| ec1, ec1-dt | Change email · new address | 844 / 900 | /account/email |
| ec1e, ec1e-dt | Change email · already used by another account | 844 / 984 | /account/email (error) |
| ec2, ec2-dt | Change email · code sent to the new email | 844 / 900 | /account/email (code) |
| ec2e, ec2e-dt | Change email · wrong or expired code | 844 / 958 | /account/email (code error) |
| ec3, ec3-dt | Change email · done, Settings with toast | 844 / 1697 | /account/settings (toast) |
| ec4, ec4-dt | Account secured · from the email to the old address, no sign-in | 844 / 990 | /account/secure/[token] |
| sx1p, sx1p-dt | Confirm it's you · before adding a passkey or password (D-112) | 844 / 945 | /account/confirm |
| pwd1, pwd1-dt | Account · set a password | 844 / 970 | /account/password |
| a9r, a9r-dt | Remove a way to sign in (dialog over Settings) | 844 / 1697 | /account/settings (remove open) |
| da1, da1-dt | Delete account · confirmation (dialog over Settings) | 844 / 1100 | /account/delete |

The planned rows are already in `design/frame-map.json` and `scripts/sbs/frames.json`. Create the `/preview/g1/<id>` previews with the sample data drawn in the frames, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route.

ph4, ec3, sx1e, a9r and da1 show the Settings page behind a toast or dialog. 063a builds that page in parallel, so draw the Settings background in your own components (`src/components/account/security/`). Do not create or edit `src/app/account/settings` or `src/components/account/Settings*.tsx`. Do not build the prototype browser strip or status bar. Follow the phone back arrows and close X. Code fields: 6 segmented boxes, paste, `autocomplete="one-time-code"` (D-86).

## Backend

- `stepup_tokens` already stores hashed codes, action, expiry, attempts and consumed_at (organiser cancel and date-change codes).
- `profiles.phone` is saved unverified by 060a sign-up. There is no WhatsApp code service. `passkeys` is a stub. Password sign-in is not built.
- `organizers.owner_profile_id` is `on delete restrict`. Payment records are kept 6 years (D-45).

Write one migration, `supabase/migrations/20261216000400_account_security_privacy.sql`:
- **Step-up**: reuse `stepup_tokens` with new actions (`change_email`, `add_passkey`, `set_password`, `remove_sign_in`, `delete_account`). Add `account_stepup_start(p_action)` and `account_stepup_verify(p_action, p_code)`. A confirm lasts 10 minutes and covers one action (D-87). Hashes only; limit attempts and resends.
- **Phone change** (D-87: WhatsApp code to the new number, then email code): `phone_change_requests`, `phone_change_start`, `phone_change_verify_whatsapp`, `phone_change_verify_email`. Codes last 10 minutes; ph2e and ph3e show tries left.
- **Email change**: `email_change_requests` (new email, code hash, undo token hash for ec4), `email_change_start` (refuse an email already used, ec1e), `email_change_verify`, and `email_change_undo(p_token)`, which works signed out, restores the old email, signs out every session and pauses payouts for 24 hours if the user sells tickets (ec4).
- **Delete account**: `delete_account(p_confirm)` after step-up. Anonymise the profile and keep payment records (D-45).
- Security-definer functions use `search_path = ''` and are revoked from `public`.

Do not create `blocked_organisers` or `feedback_messages`; 063a's migration 20261216000300 does.

**DB tests** in `supabase/tests/database/`: call every new function as the owner, another signed-in user and anon; wrong, expired and reused codes; too many tries; email already used; undo twice; undo by a stranger; delete as an organiser owner.

Use honest placeholders for code, notice and undo-link delivery: never claim a message was sent outside previews. Do not fake saved state.

## Rulings

- A frame beats DECISIONS.md, which beats skills (D-228).
- Light theme: neutral grey (#F7F7F7 page, white cards with an #E2E2E2 border, #EFEFEF secondary), never cream.
- Light inputs use a warm-grey #8C8170 1.5px ring, unfocused in shots, as drawn.
- Inter for headings, the wordmark, code digits, emails, phone numbers and dates. No monospace for values.
- Button pills about 56px CSS, labels bold about 19–20px. Primary buttons stay black in both themes; destructive buttons as drawn (red).
- Bottom docks have a full-width 1px divider above them.
- `SiteHeader` and `SiteFooter` stay untouched.
- Every screen works at all sizes, in light and dark. Cloudflare free plan only. Tap targets 44 px or more. No new dependencies without saying why.
- No "Example" labels (D-208). No SokoChat keys; only MYTICKET_* env names (existing Supabase client names stay). Staging Supabase only (qpomuthjhpjivauuvjso); never touch Supabase prod.
- 060a auth code (`src/app/auth/**`, `src/components/auth/**`, `src/lib/auth/**`) is off limits; link to `/auth/sign-in` from ec4 only. Password set, passkey add and Google unlink need Supabase Auth calls: put them in your own server files and report what they need.
- For any non-frame reference, give its exact page URL and use Firecrawl on that page. The frames still win.

## Decided (project lead, 2026-12-15)

- sx1p says Confirm it's you is "not asked if you signed in with Google, an email code or a passkey less than 10 minutes ago", but D-87 says a recent Google sign-in does not count. Draw sx1p as framed; enforce D-87 on the server.
- da1 shows only "Type DELETE"; D-87 also requires Confirm it's you before delete. Draw da1 as framed; require a valid delete step-up on the server.
- sx1e offers "Use a passkey", and passkeys are a stub. Show it only in previews, as drawn.
- Phone numbers are not unique, and 060a saves them unverified. Add no unique rule in this batch; report it.
- Delete for an organiser owner: refuse with an honest message and no new screen.

## Proof required

- Step-by-step screenshots of the live routes (phone change steps and errors, email change steps and errors, ec4, sx1p, pwd1, a9r, da1), phone and desktop, light and dark.
- `npm run sbs -- --ids <all 34 ids> --themes light,dark`: same-size side-by-sides of every id, phone and desktop, light and dark, from the final head, under `artifacts/sbs/`. Check each by eye; MAE scores do not prove a match.
- DB test output with exit codes.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check), with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No video.

## Out of scope: do not touch

- 063a files: `src/app/account/{settings,saved,name,blocked,feedback}/**`, `src/components/account/` except `security/`, `src/styles/account.css`, migration 20261216000300, `saved_events`, `blocked_organisers`, `feedback_messages` and the new `profiles` reminder columns.
- `src/app/tap-to-sign-in/**`, `src/components/ui/*`.
- `scripts/design-check.mjs`, `scripts/sbs/**` (except frame rows), `.github/workflows/ci.yml`.
- Transfers (062), organiser files, payments, payouts, Supabase prod.

Shared with 063a: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep identical), and `src/app/preview/g1/[state]/page.tsx` (dispatch lines only, to your own `src/components/account/security/AccountSecurityPreview.tsx`). Put new styles in `src/styles/account-security.css`.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: supabase, supabase-postgres-best-practices, security-audit, nextjs-best-practices, nextjs-on-cloudflare, mobile-native, modal-and-overlay-patterns, wcag-accessibility, ui-ux-pro-max, verification-before-completion, test-driven-development, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, open questions, and skills used, one line each. Say which previews and live routes render each frame, list new functions and DB tests, and list backend gaps.
