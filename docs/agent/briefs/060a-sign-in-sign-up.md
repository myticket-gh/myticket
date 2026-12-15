# 060a: Sign-in and sign-up

Repo myticket-gh/myticket. Branch `build/060a-sign-in-sign-up`, off `build/001-foundations` (3e38cb1). One PR into `build/001-foundations`. Do not merge it. I review and merge.

One builder does the whole group and reports once at the end. Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build the WhatsApp-code sign-in, the new-account profile step and its missing-phone error, the WhatsApp phone check and its wrong-code state, and the passkey offer after first sign-in, matching the approved frames exactly. The approved designs are the spec, followed exactly. In scope: 12 frame ids.

The email code and Google sign-in already work on `/auth/sign-in` (old look a1, a2). Keep them working. The WhatsApp code (a2w, a3v, a3ve) and passkey (a4) screens are UI with honest placeholders, unless the backend is small and safe. A placeholder must not claim a code was sent or a passkey was added.

## Frames

Approved PNGs are in `design/approved/`, as `<id>-light.png` and `<id>-dark.png`.

| Frame | What | Viewport | Planned live route |
|---|---|---|---|
| a2w, a2w-dt | Sign in with a WhatsApp code | 390×844, 1440×1038 | /auth/sign-in/whatsapp |
| a3, a3-dt | Profile step · new account, phone required | 390×844, 1440×1106 | /auth/profile |
| a3e, a3e-dt | Profile step · error, phone missing | 390×844, 1440×1052 | /auth/profile (error state) |
| a3v, a3v-dt | Create account · check phone by WhatsApp code (D-111) | 390×844, 1440×946 | /auth/profile/verify |
| a3ve, a3ve-dt | Create account · wrong WhatsApp code (D-137) | 390×844, 1440×934 | /auth/profile/verify (error state) |
| a4, a4-dt | Passkey offer · after first sign-in | 390×844, 1440×3173 | sheet over the page after sign-in |

Routes are suggestions; report the routes you build. The map rows are added to `design/frame-map.json` and `scripts/sbs/frames.json` with `planned: true` and route `/preview/g1/<id>`. Create those previews with sample data, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route.

a4 and a4-dt are sheets over the signed-in homepage; a4-dt is tall because the homepage behind it is long. Match the sheet and the scrim. Follow the phone back arrows (D-82). Do not build the prototype browser strip or status bar.

## Backend it relies on

- `profiles` has `display_name` and `phone`. a3 saves the full name and phone number for the signed-in user. Validate Ghana numbers as drawn.
- Email code: `signInWithOtp` and `verifyOtp` in `src/app/auth/sign-in/sign-in-client.tsx`. Google: `signInWithOAuth`.
- Gaps: no WhatsApp sign-in code or phone-verification code service; `passkeys` is a stub table (id, profile_id, created_at). No profile-complete flag found; check before adding one.
- Any migration is written but not applied to any hosted database. Say so. Do not fake saved state. Where data or a service is missing, show an honest state and list the gap as UNCERTAIN.

## Rulings

- Frames beat DECISIONS.md, which beats skills (D-228).
- Light theme: neutral grey tokens (#F7F7F7 page, white cards with an #E2E2E2 border, #EFEFEF secondary), never cream.
- Light inputs use a warm-grey #8C8170 1.5px ring, unfocused in shots, as drawn.
- Inter for headings and the wordmark, unless the frame shows otherwise.
- Dark primary buttons are as drawn. Check each frame: on a3-dt and others the dark primary can be light or near-black. Dark body text is neutral grey, not tan.
- The phone number is verified with a WhatsApp code at sign-up (D-111). a3ve shows tries left, Send a new code and Change number (D-137). a4 right after sign-up asks no code (D-136).
- Every screen works at all sizes, in light and dark. Cloudflare free plan only. No new dependencies without saying why.
- No "Example" labels (D-208).
- Mobbin could not be checked (paid plan required). These frames have no outside reference page known to me. For any non-frame reference, give its exact page URL and use Firecrawl on that page. The frames still win.

## Proof required

- Step-by-step screenshots of the live routes, phone and desktop, light and dark, including a3e and a3ve errors.
- `npm run sbs -- --ids <all 12 ids> --themes light,dark`: same-size side-by-sides of every id, phone and desktop, light and dark, from the final head, under `artifacts/sbs/`. Check each one by eye and fix differences.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check). Give output with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No video.

## Out of scope: do not touch

- The other group's files: `src/app/organizer/**`, `src/components/organizer/**`, `src/lib/organizer/**`, `src/styles/organiser-*.css`.
- 059a (help and legal, PR #43, still open): its frames, pages and the design-check files (`scripts/design-check.mjs`, `scripts/sbs/**` except appending frame rows, `.github/workflows/ci.yml`).
- The held footer and sticky site header (`src/components/shell/SiteFooter.tsx`, `SiteHeader.tsx`).
- Account and settings screens, transfers, payments, payouts and Supabase prod.

Shared with the other branch: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep them identical), and `src/app/preview/g1/[state]/page.tsx` (add a dispatch line to your own preview component, for example `src/components/auth/SignInPreview.tsx`). Put new styles in your own stylesheet, for example `src/styles/sign-in.css`.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, supabase, security-audit, mobile-native, modal-and-overlay-patterns, wcag-accessibility, ui-ux-pro-max, verification-before-completion, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, UNCERTAIN items, and skills used, one line each. Say which previews and live routes render each frame, and list backend gaps.
