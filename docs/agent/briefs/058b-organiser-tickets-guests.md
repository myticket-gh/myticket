# 058b: Organiser ticket types and guests

Repo myticket-gh/myticket. Branch `build/058b-organiser-tickets-guests`, off `build/001-foundations` (c815af0). One PR into `build/001-foundations`. Do not merge it. I review and merge.

One builder does the whole group and reports once at the end. No step-by-step handovers.

Read first: `AGENTS.md` (standing rules, not repeated here), `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build the organiser's ticket types list and edit panel, the guest list, guest detail with manual check-in, the download guest list dialog, and the "no sales yet" state, matching the approved frames exactly. In scope: 12 frame ids.

Held, not in this batch: coupons (m3–m5, m4z), hosts and gate staff (m10, m10r, m11), adding guest-list tickets (m8g), share kit and promoter links, the manage hub restyle (m0), the footer and the sticky site header.

## Frames

Approved PNGs are in `design/approved/`. Light and dark files are `<id>-light.png` and `<id>-dark.png`.

| Frame | What | Viewport | Planned live route |
|---|---|---|---|
| m1, m1-dt | Ticket types · sales periods | 390×844, 1440×900 | /organizer/events/[id]/tickets |
| m2, m2-dt | Ticket type · edit with its own sales period | 390×844, 1440×1100 | /organizer/events/[id]/tickets (edit panel) |
| m8, m8-dt | Guest list · search, sort, check in, not going | 390×844, 1440×900 | /organizer/events/[id]/guests |
| m8d, m8d-dt | Guests · download the guest list | 390×844, 1440×1100 | /organizer/events/[id]/guests (download dialog) |
| m9, m9-dt | Guest detail · manual check-in | 390×844, 1440×1100 | /organizer/events/[id]/guests (guest detail) |
| es4, es4-dt | Empty · organiser event with no sales yet | 390×844, 1440×900 | /organizer/events/[id] (no sales yet) |

The map rows are already added with `planned: true` and the preview route `/preview/g1/<id>`. Create those previews with sample data so `npm run sbs` can shoot them. Then build the live routes. Keep each row's `route` on `/preview/g1/<id>`, because the frame-map unit test requires preview routes; drop `planned` once the preview renders the built screen, and report which live route renders each frame.

Follow the desktop frames' organiser top bar and panels. Do not build the prototype browser-chrome strip or the footer PLACEHOLDER tag.

## Backend it relies on

- `ticket_tiers` (name, price_pesewas, quantity, admits_count), `events`, `tickets` (holder_name, tier_id), `ticket_scans` (admitted, scanned_at), `orders`, `coupons`.
- `src/lib/organizer/actions.ts`: `loadOrganiser`, `loadSales` (event_sales totals), `loadCoupons`. `src/components/organizer/Chrome.tsx`.
- Fee quote for the all-in line on m1: `src/lib/fees/quote.ts`.
- Scanner check-in data: `src/lib/scanner/` and the gate sync functions.
- Gaps: ticket tiers have no sales-period, hide-after-close or max-per-order columns. Organisers have no manual check-in or "not going" action. If you add columns or functions, write the migration but do not apply it to any hosted database, and say so. Where data is missing, render the frame with the data that exists and list the gap as UNCERTAIN. Do not fake saved state.

## Rulings

- Frames beat DECISIONS.md, which beats skills (D-228).
- Organisers see only each buyer's name and ticket type, never phone or email, in any view or export. The backup code stays hidden (D-118). m8d's CSV has three columns: Name, Ticket type, Checked in.
- "Not going" is for free tickets and frees the spot (m8 note). Paid tickets are not refunded for a change of mind.
- Drag to reorder ticket types is deferred and hidden (D-48).
- Tier prices on m1 are what the organiser gets; the line "Buyers see the all-in price" follows the frame. Prices as GH¢ 250.00 (D-201).
- Dashboards and organiser screens use the same look, denser; tap targets stay 44 px or more (D-214). Where a frame differs, the frame wins.
- Only the event owner or a co-host may open these pages; reuse the existing organiser access checks.
- No "Example" labels (D-208).

## Proof required

- `npm run sbs -- --ids <all 12 ids> --themes light,dark`: side-by-sides of every frame at phone and desktop, light and dark, saved under `artifacts/sbs/`. Look at each one yourself and fix differences.
- Step-by-step screenshots of the live routes as the event owner, phone and desktop, light and dark, plus the CSV header row from a download.
- All existing checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check). Give command output with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head. Give run ids and per-job results.
- No video.

## Out of scope: do not touch

- The other group's files: `src/app/tickets/**`, `src/components/ticket/**`, `src/lib/tickets/**`, `src/styles/ticket.css`, `src/app/c/**`, `src/app/pass/**`.
- The footer and the sticky site header (`src/components/shell/SiteFooter.tsx`, `SiteHeader.tsx`), held for a later batch.
- Payouts, refunds, scanner pages and Supabase prod. `PAYOUT_RELEASE_ENABLED` stays off.
-

Shared with the other branch: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep them equal), and `src/app/preview/g1/[state]/page.tsx` (add a dispatch line to your own preview component). Put new styles in your own stylesheet.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, supabase, supabase-postgres-best-practices, ui-ux-pro-max, wcag-accessibility, repeated-component-alignment, security-audit, break-ui, verification-before-completion, run-smoke-tests, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI push and PR runs per job, proof files with commands and exit codes, UNCERTAIN items, and skills used, one line each. No video. Say which previews and live routes render each frame, and list any backend gaps.
