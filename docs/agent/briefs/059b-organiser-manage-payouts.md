# 059b: Organiser manage event, dashboard and payouts

Repo myticket-gh/myticket. Branch `build/059b-organiser-manage-payouts`, off `build/001-foundations` (4ac2f0e). One PR into `build/001-foundations`. Do not merge it. I review and merge.

One builder does the whole group and reports once at the end. Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build the organiser's getting-in instructions, ticket QR and Wallet settings, WhatsApp sales, share kit, promoter links and new-link sheet, the manage-event free-tickets warning, the free-event dashboard warning, and the payout account change and changed screens, matching the approved frames exactly. In scope: 19 frame ids.

Already built and excluded: m1, m2 and es4 (with -dt), merged in 058b. pl2 has no desktop twin in the design source, so pl2 is phone only.

Held, not in this batch: the manage hub restyle (m0), hosts and gate staff (m10, m10r, m11), coupons, Get featured, payout release, the footer and the sticky site header.

## Frames

Approved PNGs are in `design/approved/`, as `<id>-light.png` and `<id>-dark.png`.

| Frame | What | Viewport | Planned live route |
|---|---|---|---|
| m16, m16-dt | Getting in · location instructions | 390×844, 1440×900 | /organizer/events/[id]/getting-in |
| m18, m18-dt | Ticket QR and Wallet · event setting | 390×844, 1440×900 | /organizer/events/[id]/ticket-qr |
| wm1, wm1-dt | WhatsApp sales (per event, on by default) | 390×844, 1440×900 | /organizer/events/[id]/whatsapp |
| qp1, qp1-dt | Share kit · short link and QR poster | 390×866, 1440×946 | /organizer/events/[id]/share |
| pl1, pl1-dt | Promoter links · sales per link | 390×712, 1440×900 | /organizer/events/[id]/promoters |
| pl2 | New promoter link · sheet | 390×844 | promoters (sheet) |
| m0f, m0f-dt | Manage event · free tickets running out | 390×844, 1440×900 | /organizer/events/[id] |
| s10f, s10f-dt | Event dashboard · free tickets running out | 390×844, 1440×900 | /organizer/events/[id]/dashboard |
| po1, po1-dt | Change payout account · new MoMo number | 390×844, 1440×900 | /organizer/payouts/change |
| po2, po2-dt | Payout account changed · 24-hour hold | 390×844, 1440×900 | /organizer/payouts |

The map rows are added with `planned: true` and route `/preview/g1/<id>`. Create those previews with sample data, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route.

Follow the desktop frames' organiser top bar. Do not build the prototype browser strip. Keep the 058b manage, tickets and guests screens unchanged, except links into your new pages.

## Backend it relies on

- `events` has `whatsapp_sales` (default on, D-60) and `fixed_qr` (default off, D-34). Wallet backup QR (D-44) has no column.
- `src/lib/organizer/`: `actions.ts`, `live-frames.ts`, `money.ts` (payout summary, masked MoMo), `qr-poster.ts`. `src/components/organizer/frames/` has the 058b shell and styles.
- Free packs: `organizer_free_ticket_packs`, `free_pack_usage`, and the limit pages under `/organizer/events/[id]/limit`.
- Payouts: `payout_accounts` (network, account number, name, `last_changed_at`), `payout_holds`, `payout_freezes`. The release logic already holds payouts for 24 hours after an account change.
- Gaps: no getting-in text columns; no short-link or share-kit storage; `promoter_links` is a stub (id, event_id, created_at) with no name, code, opens or sales; no Wallet backup QR column; no event-code or short-link column for wm1 and qp1 found. Any migration is written but not applied to any hosted database. Say so. Where data is missing, render the frame with the data that exists and list the gap as UNCERTAIN. Do not fake saved state or stats.
- Payouts stay display-only. po1 and po2 show the frames; do not change or send a payout account unless the existing step-up flow already supports it safely, and report what you did. `PAYOUT_RELEASE_ENABLED` stays off.

## Rulings

- Frames beat DECISIONS.md, which beats skills (D-228).
- Light mode uses the neutral grey tokens (#F7F7F7 page, white cards with an #E2E2E2 border, #EFEFEF secondary), never cream.
- Use Inter for headings and poster text, not a display face, unless the frame shows otherwise. Ticket and poster art matches the frame's geometry, including the qp1 poster.
- Only the event owner or a co-host may open these pages; reuse the existing organiser access checks.
- Promoters never see buyers' names, phones or emails (pl1 note).
- Dashboards use the same look, denser; tap targets stay 44 px or more (D-214). Where a frame differs, the frame wins.
- Prices as GH¢ 250.00 (D-201). No "Example" labels (D-208).
- Mobbin could not be checked (paid plan required). For any non-frame reference, give its exact page URL and read it with Firecrawl. The frames still win.

## Proof required

- `npm run sbs -- --ids <all 19 ids> --themes light,dark`: side-by-sides of every frame, phone and desktop, light and dark, under `artifacts/sbs/`. Check each one by eye and fix differences.
- Step-by-step screenshots of the live routes as the event owner, phone and desktop, light and dark.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check). Give output with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No video.

## Out of scope: do not touch

- The other group's files: the new public pages (`src/app/help`, `faqs`, `pricing`, `contact`, `terms`, `privacy`, `refunds`, `cookies`, `report`, `gate-scanner`), `src/components/public/**`, `src/app/api/report/**`, `src/lib/reports/**`, `src/lib/nav/public-links.ts`.
- The design-check: `scripts/design-check.mjs`, `scripts/sbs/**` except appending frame rows to `frames.json`, and `.github/workflows/ci.yml`. 059a changes these.
- The footer and the sticky site header (`src/components/shell/SiteFooter.tsx`, `SiteHeader.tsx`), held for a later batch.
- Buyer screens: `src/app/tickets/**`, `src/components/my-tickets/**`, `src/components/ticket/**`, `src/lib/tickets/**`.
- Payout release, refunds, scanner pages and Supabase prod. `PAYOUT_RELEASE_ENABLED` stays off.

Shared with the other branch: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep them equal), and `src/app/preview/g1/[state]/page.tsx` (add a dispatch line to your own preview component). Put new styles in your own stylesheet or `src/styles/organiser-frames.css`.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, supabase, supabase-postgres-best-practices, ui-ux-pro-max, wcag-accessibility, security-audit, verification-before-completion, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, UNCERTAIN items, and skills used, one line each. Say which previews and live routes render each frame, and list any backend gaps.
