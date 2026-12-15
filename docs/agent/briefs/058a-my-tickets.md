# 058a: My tickets and receipts (buyer)

Repo myticket-gh/myticket. Branch `build/058a-my-tickets`, off `build/001-foundations` (c815af0). One PR into `build/001-foundations`. Do not merge it. I review and merge.

One builder does the whole group and reports once at the end. No step-by-step handovers.

Read first: `AGENTS.md` (standing rules, not repeated here), `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build the buyer's My tickets list, receipts, empty and loading states, and free-event cancel registration, matching the approved frames exactly. In scope: 13 frame ids.

Held, not in this batch: ticket transfers (t1–t7, t4b, t5, cx3), the account area, Find my tickets restyle, the footer and the sticky site header.

## Frames

Approved PNGs are in `design/approved/`. Light and dark files are `<id>-light.png` and `<id>-dark.png`. `a6-dk.png` is the dedicated dark copy of a6, reference only (D-212: build dark once, as a theme).

| Frame | What | Viewport | Planned live route |
|---|---|---|---|
| a6, a6-dt | My tickets · Upcoming | 390×844, 1440×1175 | /tickets |
| a6-dk | a6 dark reference copy | 390×844 | /tickets |
| a7, a7-dt | My tickets · Past, with receipts | 390×844, 1440×1238 | /tickets/past |
| es1, es1-dt | Empty · My tickets | 390×844, 1440×1095 | /tickets |
| sk3, sk3-dt | Loading skeleton · My tickets | 390×844, 1440×1215 | /tickets |
| rc1, rc1-dt | Receipt detail | 390×844, 1440×1126 | /tickets/[reference]/receipt |
| b7, b7-dt | Cancel registration · free event, confirm | 390×844, 1440×1152 | /c/[reference]/ticket (dialog) |

The map rows are already added with `planned: true` and the preview route `/preview/g1/<id>`. Create those previews with sample data so `npm run sbs` can shoot them, the same way 023c did. Then build the live routes. Keep each row's `route` on `/preview/g1/<id>`, because the frame-map unit test requires preview routes; drop `planned` once the preview renders the built screen, and report which live route renders each frame.

## Backend it relies on

- Tables `tickets`, `orders`, `payments`, `refunds`, `events`, `ticket_tiers`. Buyers can read their own orders and tickets (RLS `orders_select_buyer`, `tickets_select_buyer`).
- `src/lib/tickets/`: pass data (`pass.ts`, `db.ts`), ticket states, pass cache (offline "Ready offline" state), `lifecycle.ts`.
- 023c screens: tk5 (My tickets · mixed states), the ticket pass, and the receipt rows on confirmation. Reuse their components and styles.
- Fee quote: `src/lib/fees/quote.ts`.
- Gap: there is no cancel-registration action for free tickets. If you add one, keep it small, server-side, and limited to the buyer's own free ticket. If it needs a migration, write it but do not apply it to any hosted database, and say so. Mark it UNCERTAIN if unsure.
- Guest buyers reach their tickets through Find my tickets (/find). "Missing a ticket? Link it here" on a6 links to /find.

## Rulings

- Frames beat DECISIONS.md, which beats skills (D-228).
- Desktop says "this device", not "this phone" (D-90). a6-dt says "Ready offline on this device"; the phone frames say "this phone".
- Desktop "Add to Apple Wallet" becomes "Send the Wallet pass to my phone" (D-90, D-96). Transfer on a6-dt is drawn but transfers are held: show it as drawn only if it can link somewhere safe, otherwise show it as drawn and report it as UNCERTAIN.
- Prices as GH¢ 250.00 with a non-breaking space (D-201). Fee names "Booking fee" and "Payment fee" (D-93).
- Receipt fee rows: follow the rc1 frame for weight and face.
- Refunded and cancelled rows on a7 follow the frame wording, including "Ticket price refunded" and non-refundable fees (D-41).
- Loading skeleton is static, no shimmer (D-216).
- No "Example" labels (D-208).

## Proof required

- `npm run sbs -- --ids <all 13 ids> --themes light,dark`: side-by-sides of every frame at phone and desktop, light and dark, saved under `artifacts/sbs/`. Look at each one yourself and fix differences.
- Step-by-step screenshots of the live routes with a signed-in buyer and with sample data, phone and desktop, light and dark.
- All existing checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check). Give command output with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head. Give run ids and per-job results.
- No video.

## Out of scope: do not touch

- The other group's files: `src/app/organizer/**`, `src/components/organizer/**`, `src/lib/organizer/**`, `src/app/api/organizer/**`.
- The footer and the sticky site header (`src/components/shell/SiteFooter.tsx`, `SiteHeader.tsx`), held for a later batch.
- The 023c screens' look (s06, s07, tk1–tk7, mt1, mt2, w1), except shared pieces you must reuse unchanged.
- Transfers, payouts, payments and Supabase prod. No new dependencies without saying why.

Shared with the other branch: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep them equal), and `src/app/preview/g1/[state]/page.tsx` (add a dispatch line to your own preview component). Put new styles in your own stylesheet.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, supabase, mobile-native, ui-ux-pro-max, wcag-accessibility, repeated-component-alignment, break-ui, verification-before-completion, run-smoke-tests, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI push and PR runs per job, proof files with commands and exit codes, UNCERTAIN items, and skills used, one line each. No video. Say which previews and live routes render each frame.
