# 062: Ticket transfers

Repo myticket-gh/myticket. Branch `build/062-ticket-transfers`, off `build/001-foundations` (de16485). One PR into `build/001-foundations`. Do not merge it. I review and merge.

Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`, `docs/SPEC.md` (transfers, names S16, QR signing).

## Scope

Build sending a ticket to a friend, the confirm dialog, the sent state, the recipient's claim and its email code, the used or expired claim link, My tickets after a transfer, a cancelled transfer and a transfer not claimed by the cut-off, matching the approved frames exactly. In scope: 18 frame ids. Also build the transfer backend.

Not in this batch: real email or WhatsApp delivery, resale (later, D-22), account screens.

## Frames

Approved PNGs are in `design/approved/`, as `<id>-light.png` and `<id>-dark.png`.

| Frame | What | Viewport | Planned live route |
|---|---|---|---|
| t1, t1-dt | Transfer · enter friend's email or phone | 390×844, 1440×1032 | /tickets/[reference]/transfer |
| t2, t2-dt | Transfer · confirm (dialog over t1) | 390×844, 1440×1100 | transfer (dialog) |
| t3, t3-dt | Transfer · sent, with Cancel transfer | 390×844, 1440×1076 | transfer/sent |
| t4, t4-dt | Recipient · claim a transferred ticket | 390×844, 1440×1088 | /claim/[token] |
| t4b, t4b-dt | Recipient · enter the email code to claim | 390×844, 1440×900 | /claim/[token]/code |
| cx3, cx3-dt | Claim link already used or expired | 390×844, 1440×1007 | /claim/[token] (used or expired) |
| t5, t5-dt | My tickets · sender after transfer | 390×844, 1440×1040 | /tickets |
| t6, t6-dt | Transfer cancelled · back with you (D-114) | 390×844, 1440×996 | transfer/cancelled |
| t7, t7-dt | Not claimed by the cut-off · back with you (D-114) | 390×844, 1440×953 | ticket (returned state) |

The map rows are added to `design/frame-map.json` and `scripts/sbs/frames.json` with `planned: true` and route `/preview/g1/<id>`. Create those previews with sample data, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route.

t2 is a dialog over t1 with a scrim. Follow the phone close X and back arrows (D-82). Do not build the prototype browser strip or status bar. Desktop frames show the site header and footer: reuse them unchanged.

## Backend

`ticket_transfers` holds only id, ticket_id and created_at, plus the 057 guard trigger: no offer, claim, cancel or cut-off logic.

Write one migration that:
- Adds sender, recipient email or phone, recipient name, status (pending, claimed, cancelled, expired), claim token and code hashes, attempts, expires_at (the cut-off), claimed_at, cancelled_at. Keep the 057 trigger.
- **Offer** (`transfer_ticket`): current holder only; refuse after the cut-off, a pending transfer, or your own contact. t1 and t2 say the sender's QR stops working the moment the transfer is sent: rotate the key pair and bump `revocation` on offer.
- **Claim** (`claim_transfer_start`, `claim_transfer_verify`): by link, confirmed with a 6-digit code to the recipient's email or phone (t4, t4b). Hashes only; limit attempts and resends. On success make the recipient the holder, set `holder_name` from t4 (S16), and issue a new key pair, public token and backup code with `revocation` bumped, so the old QR, link and backup code stop working. A used, cancelled, expired or past-cut-off link shows cx3.
- **Cancel** (`cancel_transfer`): sender only, while pending. t6 gives the sender a new QR.
- **Cut-off**: 1 hour before the event starts (D-43), or before the first covered session for multi-day passes (D-113). Unclaimed transfers return to the sender then, with a new QR (D-114, t7). Expire lazily on read if no scheduled job is available; say which.
- Transfers are free, with no price (t1). No resale. No transfer-count limit is written anywhere; do not invent one. UNCERTAIN.
- RLS on, no direct client writes; reads only for sender, recipient and platform admin. Writes go through security-definer functions with `search_path = ''`, revoked from `public`, using `private.organizer_ids_for_profile()`-style helpers where relevant. Claim links are unguessable.
- Delivery of links, codes and notices is out of scope. Use honest placeholders: never claim a message was sent outside previews, and queue nothing.

**DB tests** in `supabase/tests/database/`: call every new function as the sender, the recipient and a stranger (signed in and anon), plus double claim, claim after cancel or cut-off, and the old QR or token after offer, claim, cancel and expiry. A recent bug shipped because functions were never called in tests.

Do not apply the migration to any hosted database. Say so. Do not fake saved state; show an honest state and list gaps as UNCERTAIN.

## Rulings

- Frames beat DECISIONS.md, which beats skills (D-228). t2 says "You can't undo this." while t3 offers Cancel transfer; draw both as framed.
- Light theme: neutral grey tokens (#F7F7F7 page, white cards with an #E2E2E2 border, #EFEFEF secondary), never cream.
- Light inputs use a warm-grey #8C8170 1.5px ring, unfocused in shots, as drawn.
- Inter for headings, the wordmark, code digits, emails and dates. No monospace for values.
- Dark primary buttons as drawn. Dark body text is neutral grey, not tan.
- Button labels bold, about 20px, in tall pills (about 64px), as drawn.
- One claim deadline on every screen: the cut-off (D-114). cx3 also says "or the 7 days ran out"; draw it as framed. UNCERTAIN.
- Every screen works at all sizes, in light and dark. Cloudflare free plan only. Tap targets 44 px or more (D-214). No new dependencies without saying why.
- No "Example" labels (D-208). MYTICKET_* env names only. Never touch Supabase prod.
- Mobbin could not be checked (paid plan). No outside reference page is known for these frames. For any non-frame reference, give its exact page URL and use Firecrawl on that page. The frames still win.

## Proof required

- Step-by-step screenshots of the live routes (offer, confirm, send, cancel, claim, cx3, t5, t7), phone and desktop, light and dark.
- `npm run sbs -- --ids <all 18 ids> --themes light,dark`: same-size side-by-sides of every id, phone and desktop, light and dark, from the final head, under `artifacts/sbs/`. Check each by eye; MAE scores do not prove a match.
- DB test output with exit codes.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check). Give output with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No video.

## Out of scope: do not touch

- `src/components/shell/SiteHeader.tsx`, `SiteFooter.tsx`, `OrganiserShell`, `src/components/ui/*`.
- The auth code just merged (`src/app/auth/**`, `src/components/auth/**`), except linking to sign-in where a frame shows it.
- `scripts/design-check.mjs`, `scripts/sbs/**` (except appending frame rows), `.github/workflows/ci.yml`.
- Organiser files, payments, payouts and Supabase prod.

Shared with other branches: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep them identical), and `src/app/preview/g1/[state]/page.tsx` (dispatch lines only, to your own preview component, for example `src/components/tickets/TransferPreview.tsx`). Put new styles in your own stylesheet, for example `src/styles/transfers.css`. t5 changes the 058a My tickets list only to add the Transferred card.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: supabase, supabase-postgres-best-practices, security-audit, nextjs-best-practices, nextjs-on-cloudflare, mobile-native, wcag-accessibility, modal-and-overlay-patterns, ui-ux-pro-max, verification-before-completion, test-driven-development. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, UNCERTAIN items, and skills used, one line each. Say which previews and live routes render each frame, list the new functions and DB tests, and list backend gaps.
