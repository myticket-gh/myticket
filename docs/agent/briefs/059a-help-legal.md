# 059a: Help, legal and public pages, plus a blocking design-check

Repo myticket-gh/myticket. Branch `build/059a-help-legal`, off `build/001-foundations` (4ac2f0e). One PR into `build/001-foundations`. Do not merge it. I review and merge.

One builder does the whole group and reports once at the end. Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## First: make the design-check block merges

Today `scripts/design-check.mjs` scores each mapped frame's mean absolute channel difference against its approved PNG. One limit of 110 in `scripts/sbs/calibration.json` decides `over`, and CI runs it in `e2e` with `continue-on-error: true`, so it never fails. The limit is high because desktop light shots scored 85 to 106.5 from the held header, footer and browser strip. The 058b cream screens scored 12 to 35 and passed.

1. **Mask held regions** in both images before scoring: the desktop prototype browser strip, site header and site footer; on phone, the status bar and any drawn browser address bar. Record the bands per frame in CSS px.
2. **Per-frame thresholds.** Score every merged known-good frame from 023c, 057, 058a and 058b, light and dark. Set each threshold to its score plus a margin from three repeat runs, for example the larger of 10% or 2 points. Store scores, thresholds and masks in `calibration.json`. A frame without an entry uses the strictest threshold of its class.
3. **Palette check.** Sample the page background (most common colour in the scored area) and the primary button fill in the approved PNG and the build. Fail if any channel differs by more than 3. Cream `#F7F2EA` against `#F7F7F7` differs by 5 and 13.
4. **Prove it.** On 2ab974c (058b before the grey fix), the 058b light frames must fail on palette. The merged base must pass.
5. **Block.** Remove `continue-on-error` so a failure fails `e2e`. Keep 9 jobs. Skip `planned: true` rows and list them. A missing PNG or failed preview is a failure.

## Frames

Approved PNGs are in `design/approved/` as `<id>-light.png` and `<id>-dark.png`. In scope: 22 ids.

| Frame | What | Viewport | Planned live route |
|---|---|---|---|
| lg1, lg1-dt | Legal · Terms of use | 390×844, 1440×1114 | /terms |
| lg2, lg2-dt | Legal · Privacy | 390×844, 1440×1094 | /privacy |
| lg3, lg3-dt | Legal · Refund policy | 390×963, 1440×1336 | /refunds |
| ck1, ck1-dt | Legal · Cookies | 390×844, 1440×1053 | /cookies |
| hp1, hp1-dt | Help centre | 390×844, 1440×1201 | /help |
| fq1, fq1-dt | FAQs | 390×844, 1440×1317 | /faqs |
| pr1, pr1-dt | Pricing | 390×844, 1440×1080 | /pricing |
| ct1, ct1-dt | Contact us | 390×844, 1440×1107 | /contact |
| ct2, ct2-dt | Contact us · message sent | 390×844, 1440×900 | /contact (sent state) |
| gs1, gs1-dt | Gate scanner page | 390×844, 1440×975 | /gate-scanner (UNCERTAIN) |
| rp2, rp2-dt | Report an event | 390×836, 1440×1156 | /report |

The map rows are added with `planned: true` and route `/preview/g1/<id>`. Create those previews with sample data, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route. Follow the phone back arrows (D-82); do not build the prototype browser strip.

## Backend it relies on

- These pages are static. Use the frame text as written.
- rp2 posts to `POST /api/report` with Turnstile, as `ReportEventForm.tsx` does. Gap: reports accept only `scam`, `pay_outside` and `didnt_happen`, but rp2 draws five reasons. Map them and mark UNCERTAIN, or write a migration adding the missing reasons.
- Gap: ct1 has no contact-message backend. Build the form and ct2 without faking delivery; mark it UNCERTAIN.
- Any migration is written but not applied to any hosted database. Say so.
- `src/lib/nav/public-links.ts` lists these paths as unbuilt (no prefetch). You may remove the paths you build. The footer links Gate scanner to `/gate/example`; report it as UNCERTAIN.

## Rulings

- Frames beat DECISIONS.md, which beats skills (D-228).
- Legal text stays draft (D-50): keep the "Draft · needs legal review" badge. Support contacts are placeholders (D-55): keep the drawn PLACEHOLDER notes.
- Light mode uses the neutral grey tokens (#F7F7F7 page, white cards with an #E2E2E2 border, #EFEFEF secondary), never cream.
- Use Inter for headings and poster text, not a display face, unless the frame shows otherwise. Ticket and poster art matches the frame's geometry.
- Prices as GH¢ 250.00 (D-201). No "Example" labels (D-208).
- Mobbin could not be checked (paid plan required). For any non-frame reference, give its exact page URL and read it with Firecrawl. The frames still win.

## Proof required

- `npm run sbs -- --ids <all 22 ids> --themes light,dark`: side-by-sides of every frame, phone and desktop, light and dark, under `artifacts/sbs/`. Check each one by eye and fix differences.
- Step-by-step screenshots of the live routes, phone and desktop, light and dark, including a sent rp2 report and ct2.
- The design-check report, thresholds and calibration, plus the 2ab974c cream proof.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e. Give output with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No video.

## Out of scope: do not touch

- The other group's files: `src/app/organizer/**`, `src/components/organizer/**`, `src/lib/organizer/**`, `src/app/api/organizer/**`, `src/styles/organiser-frames.css`.
- The footer and the sticky site header (`src/components/shell/SiteFooter.tsx`, `SiteHeader.tsx`), held for a later batch.
- The 023c, 058a and 058b screens' look, except shared pieces reused unchanged.
- Payouts, payments and Supabase prod. `PAYOUT_RELEASE_ENABLED` stays off. No new dependencies without saying why.

Shared with the other branch: `design/frame-map.json` and `scripts/sbs/frames.json` (append only, keep them equal), `src/app/preview/g1/[state]/page.tsx` (add a dispatch line to your own preview component), and `src/lib/nav/public-links.ts` (minimal edits). The other branch must not touch the design-check scripts, `calibration.json` or `.github/workflows/ci.yml`. Put new styles in your own stylesheet.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, semantic-html-and-seo, wcag-accessibility, ui-ux-pro-max, verification-before-completion, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, UNCERTAIN items, and skills used, one line each. Say which previews and live routes render each frame, and list backend gaps.
