# 060b: Organiser coupons, guest-list tickets, hosts and create event

Repo myticket-gh/myticket. Branch `build/060b-organiser-coupons-hosts-create`, off `build/001-foundations` (3e38cb1). One PR into `build/001-foundations`. Do not merge it. I review and merge.

One builder does the whole group and reports once at the end. Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build the new coupon with 100% off, add a guest-list ticket, what each role can do, add a host, lineup and Good to know, and dates and passes for multi-day events, matching the approved frames exactly. The approved designs are the spec, followed exactly. In scope: 12 frame ids.

Not in this batch: old-look coupons (m3–m5) and hosts list (m10), which count as built; Get featured; the manage hub restyle (m0); deferred m6, m7, m12, m17 (D-48).

## Frames

Approved PNGs are in `design/approved/`, as `<id>-light.png` and `<id>-dark.png`.

| Frame | What | Viewport | Planned live route |
|---|---|---|---|
| m4z, m4z-dt | New coupon · 100% off makes a free ticket (D-115) | 390×844, 1440×900 | /organizer/events/[id]/coupons/new |
| m8g, m8g-dt | Guests · add a guest-list ticket (D-115) | 390×844, 1440×1100 | guests (sheet) |
| m10r, m10r-dt | Hosts and gate staff · what each role can do (D-117) | 390×844, 1440×958 | /organizer/events/[id]/gate/roles |
| m11, m11-dt | Add a host · by email or phone, pick a role | 390×844, 1440×1100 | hosts (sheet) |
| c1l, c1l-dt | Create or edit event · Lineup and Good to know | 390×1117, 1440×1195 | /organizer/events/[id]/lineup |
| c1m, c1m-dt | Create event · several days, with day passes | 390×1170, 1440×1189 | /organizer/events/new (dates and passes) |

Routes are suggestions; report the routes you build. The map rows are added to `design/frame-map.json` and `scripts/sbs/frames.json` with `planned: true` and route `/preview/g1/<id>`. Create those previews with sample data, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route.

m8g and m11 are sheets over the guests list and the hosts list, with a scrim. Match the sheet and the scrim. Reuse `OrganiserShell` (it has the Inter bold wordmark) unchanged. Do not build the prototype browser strip. Keep the 058b and 059b organiser screens unchanged, except links into your new pages.

## Backend it relies on

- `coupons`: code, kind, percent_off, amount_off_pesewas, max_uses, uses, expires_at, active. Coupon actions exist in `src/lib/organizer/actions.ts`.
- Guest list: the 058b migration and `organiser_guest_list`. Tickets have holder_name and tier.
- Roles: `organizer_members` (organizer_id, profile_id, role). `cohost_roles` is a stub. `gate_links` exist.
- Gaps: no guest-list ticket marker found; no host invite by email or phone found; no lineup, Good to know or event-days storage found. Check before adding columns.
- Any migration is written but not applied to any hosted database. Say so. Where data is missing, render the frame with the data that exists and list the gap as UNCERTAIN. Do not fake saved state, invites sent or tickets issued.

## Rulings

- Frames beat DECISIONS.md, which beats skills (D-228).
- Light theme: neutral grey tokens (#F7F7F7 page, white cards with an #E2E2E2 border, #EFEFEF secondary), never cream.
- Light inputs use a warm-grey #8C8170 1.5px ring, unfocused in shots, as drawn. m8g draws a 2px dark ring on the focused field; follow the frame.
- Inter for headings and the wordmark, unless the frame shows otherwise.
- Dark primary buttons are as drawn. Check each frame: in dark, m4z and c1l draw light buttons. Dark body text is neutral grey, not tan.
- 100% off makes a free ticket and uses the free 100 (D-115). A discount can't be more than the ticket price. Adding free guest-list tickets is owner-only (D-117). Co-host limits follow D-117 and D-138, and the m10r table as drawn.
- Organisers see only each buyer's name and ticket type, never phone or email (D-118). m11 enters the host's own email or phone, which is fine.
- Only the event owner or an allowed co-host may open these pages; reuse the existing organiser access checks.
- Every screen works at all sizes, in light and dark. Cloudflare free plan only. Tap targets stay 44 px or more (D-214). No new dependencies without saying why.
- Prices as GH¢ 250.00 (D-201). No "Example" labels (D-208).
- Mobbin could not be checked (paid plan required). These frames have no outside reference page known to me. For any non-frame reference, give its exact page URL and use Firecrawl on that page. The frames still win.

## Proof required

- Step-by-step screenshots of the live routes as the event owner, phone and desktop, light and dark, including the m8g and m11 sheets.
- `npm run sbs -- --ids <all 12 ids> --themes light,dark`: same-size side-by-sides of every id, phone and desktop, light and dark, from the final head, under `artifacts/sbs/`. Check each one by eye and fix differences.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check). Give output with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No video.

## Out of scope: do not touch

- The other group's files: `src/app/auth/**`, `src/components/auth/**`, `src/app/tap-to-sign-in/**`.
- 059a (help and legal, PR #43, still open): its frames, pages and the design-check files (`scripts/design-check.mjs`, `scripts/sbs/**` except appending frame rows, `.github/workflows/ci.yml`).
- The held footer and sticky site header (`src/components/shell/SiteFooter.tsx`, `SiteHeader.tsx`).
- Buyer screens, Get featured, payouts, refunds, scanner pages and Supabase prod. `PAYOUT_RELEASE_ENABLED` stays off.

Shared with the other branch: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep them identical), and `src/app/preview/g1/[state]/page.tsx` (add a dispatch line to your own preview component, for example `src/components/organizer/setup/OrganiserSetupPreview.tsx`). Put new styles in your own stylesheet, for example `src/styles/organiser-setup.css`.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, supabase, supabase-postgres-best-practices, modal-and-overlay-patterns, ui-ux-pro-max, wcag-accessibility, security-audit, verification-before-completion, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, UNCERTAIN items, and skills used, one line each. Say which previews and live routes render each frame, and list any backend gaps.
