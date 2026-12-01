# My Ticket · design notes v13.1 (29 Nov 2026)

**Current (t145u, 30 Nov 2026):** Figma file `AJNsqlKKJoUXt4C0KbZO57`, phone board node **87-2** (285 frames: 267 app screens + 18 board items) and desktop board node **91-2** (204 `-dt` frames), both sent t143u from `src/capture-phone.html` and `src/capture-desktop.html`. Board: `src/index.html` (489 frames). Flow map: 745 phone + 675 desktop connections, 0 dead ends, 0 unmapped controls. Nothing is built.

*Original v13.1 header (29 Nov, kept for history):* Figma node 64-2 (v13.1 phone page) plus the "v13.1 desktop" page (t120u; replaced 62-2 and all earlier pages). Board then: 228 frames (206 app screens + 22 board items).

Source of the pass: `reviews/PM-REVIEW-v13.md` (all High, Medium and Low fixes + must-have frontend items) with the owner's overrides (t108u) and the Appearance setting (t110u).

## How it was made
- `src/patch131.py`: one-time edits to existing frames (s12 close, Sponsored → Featured, "Fees shown at checkout" on b10/b11/a8/nw1, one placeholder number +233 30 000 0000, s04 coupon row, m0 See dashboard + Featured row, a9 Organiser emails · Daily sales email, a9 Appearance row, p1 live with LAUNCH PRICES).
- `src/gen11.py` (ad2 Users, Audit log, Featured to review; ad9 live calendar) and `src/gen13.py` (WhatsApp fixes, wa7b, wa18) regenerate p11/p13.
- `src/gen131.py` writes `p131.html` (45 new frames) and `dark131.css` (dark tokens, linked in part1.html).
- Build: `cat part1 pA pB pC pD p5a p5b p9 legacy p10 p11 p12 p13 p131 tail > index.html`.

## Review fixes (all applied)
| Issue | Fix |
|---|---|
| M1 | m1, m3, m8, m10 back/Done → m0 |
| M2 | s12 close (top left) → m0 (organiser) or sc1 (gate staff) |
| M3 | ad2 Users, Audit log and Featured to review rows |
| M4 | a1 Continue with Google → a3 (new) or a5 (returning) |
| M5 | em1 Find other events → d1 |
| C1 | wa4 Crew of 4 GH¢ 979.09 |
| C2 | wa2 all prices all-in (163.69, 109.64) |
| C3 | s04 Have a coupon? → s04c / s04d (wrong, expired, used up); WhatsApp wa7b |
| C4 | Featured kept, labelled "Featured" everywhere ("Paid placement by organisers" on d2) |
| C5 | "Fees shown at checkout" on b10, b11, a8, nw1 |
| U1–U18 | mapped in the flow map (s05 Pay another way → s04; wa7/wa11/wa13/wa17 → wa2; wa11 Another number → wa8; wa12 Pay by link → s04; b6/wo2 Leave waitlist → b1; b7 Keep my ticket → a6; m11 Send invite → m10; m14 → m0c; s10 share → b3, back → m0; m8 scan → s12, CSV outside; fm2 Use a different email → fm1; oe1 Email settings → a9 Daily sales email; a9 → nm1, ph1, pwd1; m0 See dashboard → s10; a3 → a4 "Create account"; Maps outside) |
| B1/B2 | global back rule + explicit arrows for s07 (guest → fm1, signed in → a6) |
| K1 | one placeholder number +233 30 000 0000 (d1, d2, wa16, hp1, ct1) |
| K2 | wa14 "sales are paused right now" + Join waitlist |
| K3 | wa5 copy: up to the lower of 10 and the ticket's limit per order |
| K4 | link buttons and reply buttons in separate messages (wa1, wa10, wa11, wa12, wa17); wa8 reply titles ≤ 20 characters ("This number") |

## New frames (45)
- **Featured (row 32):** fe1 placement, fe2 preview, p1 (live) dates and pay, fe3 receipt, fe4 my slots (active, scheduled, waiting for review, ended, not approved + refunded), ad13 admin review.
- **Account (row 33):** nm1 name, pwd1 password (inline error, disabled Save), ph1–ph4 change phone (WhatsApp code to the new number → email code → toast on a9), ap1 Appearance picker (System / Light / Dark, System by default).
- **Coupons, timers, codes (row 34):** s04c, s04d, tw1 2 minutes left (+5 min once), tw2 hold ended, cx1 wrong code, cx2 expired code, cx3 claim link used.
- **Ticket states (row 35):** tk1 sending closed, tk2 sent away, tk3 refunded, tk4 ended, tk5 mixed list, tk6 open once with signal.
- **m0c** cancelled event (row 36).
- **Spec boards (row 37):** st1 states, st2 empty lists, st3 buttons/fields/toasts, ax2 accessibility + Safari, ds2 tokens, rs1 responsive.
- **Wide (row 38):** wd1 checkout, wd2 tickets, wd3 dashboard, wd4 manage event, wd5 admin (d2, e1 already wide).
- **Dark (row 39):** d1, b1, s04, s07, a6, m0, a9, ap1 dark variants.
- **WhatsApp:** wa7b coupon not accepted, wa18 hold ending.

## Files
- `tokens.css`, `tokens.json` (light + dark + breakpoints), `COMPONENTS.md` (components and states).
- Montages: `montage-v131-01-featured`, `-02-account-phone-appearance`, `-03-coupons-codes-timers`, `-04-ticket-states-and-fixes`, `-05-spec-boards`, `-06-dark`, `-07-whatsapp-fixes`, `-08-wide`.
- Flow map: `FLOW-MAP.md` (12 flows, 481 connections), data `flowmap/flowdata-v13.1.json`.
- Audit: `reviews/work/v131/` (graph.py, ctrl.py, match.py, unmapped.py): 0 unknown ids, 0 orphans, 0 dead ends, 0 unreachable, 0 unmapped controls.

## Notes and limits
- Dark variants are colour-swapped clones; the build should use the tokens rather than these exact frames. The live ticket (s07) keeps its dark look in both themes.
- Admin (ad3–ad13) and legal pages rely on the browser back button.
- tk4 "Rate this event" opens the feedback form (fb1); a dedicated rating screen is not drawn.

## t111u update (29 Nov 2026)
- Featured price now shows the Paystack 1.95% on top: p1 shows price, Paystack fee and total (7 days Accra: GH¢ 700.00 + GH¢ 13.92 = GH¢ 713.92); fe3 receipt matches.
- Refused Featured slot = Featured price back **without fees** (Paystack fee not refunded): copy on fe1, fe3, fe4 (refused row: GH¢ 40.00 refunded) and ad13 (refusal only for safety/policy; refund amount shown).
- Back arrow added to admin ad3–ad13 (to ad2; ad4 to ad3) and legal lg1–lg3, ck1 (to previous screen, d1 when opened directly).
- Slot counts per day unchanged in Figma (3 Accra, 2 per category, 2 all cities) pending the owner's pick.

## t112u update (29 Nov 2026): Featured slots
- Owner picked 3 a day for each placement: Accra homepage 3, top of a category 3 (per category per city), all 4 cities 3.
- How the shared row works: each city's Featured row shows at most 3 events a day. All-4-cities slots take one of those 3 in every city, so Accra homepage slots on sale for a day = 3 minus all-4-cities sold that day. Kumasi, Tema and Takoradi rows are filled only by all-4-cities slots. A full day can't be picked.
- Changed frames: fe1 (counts + shared-row note), ad9 (calendar counts "of 3", Accra row shows an all-4-cities buyer, note). ad13, p1, fe2–fe4 show no counts, so they're unchanged.

## t113u update (29 Nov 2026): Featured date picker
- p1 "How long" became "Pick days": quick-pick chips (3 days / 7 days / until event) plus a December 2026 calendar for the chosen placement.
- States drawn: open (outlined), selected run (Sat 12 → Fri 18, dark), "N left" (11 Dec 1 left, 13 Dec 2 left, 19 Dec event day 1 left), Full (5–6 Dec greyed, crossed out, "Full", not tappable), after the event (dimmed). Legend under the grid.
- Colours use tokens only (--line, --muted, --ink, --paper, --ember), so the theme-dark tokens cover it; no separate dark frame was added because the dark set doesn't include p1.
- Only p1 changed (one-time patch: src/patch113.py).
- Figma: p1 plus corrected fe1/ad9 on page 56-49. The t112u page (55-49) captured an older fe1/ad9 (2 slots a day) by mistake; 56-49 replaces it.

## Merge (t115u, 29 Nov 2026)
- Full board (228 frames) re-captured as one page: https://www.figma.com/design/AJNsqlKKJoUXt4C0KbZO57?node-id=58-2. Verified before capture: fe1 says 3 slots a day, p1 has the calendar with Full / N left, fe3/fe4/ad13 have the no-fee refund copy, ad9 shows "of 3", ad3–ad13 and lg1–lg3/ck1 have back arrows. No design content changed (only the board title in the capture copy reads "v13.1 · merged").
- Old pages that can be deleted: 43-49 (v11), 45-49 (v12), 47-49 (v13), 52-49 (v13.1 first capture), 53-49 (t111u), 55-49 (t112u, stale), 56-49 (t113u).

## t118u update (29 Nov 2026): date-change limit
- Rule: at most 2 date changes per event, each new date within 90 days of announcing the change; past either limit the event is cancelled and buyers get the ticket price back (fees non-refundable). Each change keeps the 14-day keep-or-refund choice.
- m13: "Move to a new date" row shows "Date changes left: 2 of 2, new date within 90 days" (src/patch118.py, one-time).
- md1: "Date changes left: 2 of 2 · this one leaves 1" card; under New start "Pick a date up to Sun 28 Feb 2027 (90 days from today). Later dates can't be picked."; info line explaining the limit (gen11.py).
- New md2 (gen131.py, row 36): blocked state "No date changes left (0 of 2)" with Cancel event (→ m14), Back to Manage event (→ m13) and Help centre.
- Board now 229 frames (207 app screens + 22 board items), 486 connections. Merged Figma page re-captured: https://www.figma.com/design/AJNsqlKKJoUXt4C0KbZO57?node-id=62-2 (replaces 58-2).
- Montage: montage-v131-12-t118u-date-change-limit.png.


## Desktop pass (t120u, 29 Nov 2026)
Owner asked: "build every desktop screen fully". Design only, nothing built.
- **155 desktop frames**, named `<id>-dt`, 1440 wide, Luma-style wide layout like d2/e1/wd1-wd5, light theme, Syne/Inter/JetBrains Mono, same tokens. Same content, copy, states and prices as the phone frame each one comes from (they are generated from the phone markup by `src/gen_dt.py`, so the words and numbers can't drift).
- Every desktop frame has the desktop header (`.dnav`). Public and buyer pages have the full public footer; organiser, Featured, scanner and admin tools have the slim one-line footer. See COMPONENTS.md "Desktop".
- Sheets become centred dialogs (560); filters, ticket type editor and guest detail open as a right drawer; the account menu is a dropdown; the checkout sheet becomes a full page with totals and Pay in a sticky right side panel; phone bottom bars become that side panel; toasts stay (bottom centre).
- d1-dt is the existing desktop Discover (d2) and b1-dt the existing desktop event page (e1) with the public footer.
- **52 phone screens have no desktop version** and why: WhatsApp buying and Emails/WhatsApp messages (chat and inbox screens, not app pages); gate scanner camera screens s12, s13a-c, sc1-sc6, sc8 (phone camera only; sc7 does get a desktop frame); w2, gw1 (Apple/Google Wallet passes); pw1 (iPhone Add to Home Screen tip); d2, e1 (already desktop); deferred screens. Full list in `dt-list.json` and DESKTOP-PROGRESS.md.
- Flow data: each desktop frame is a row with `desktop: true` and `of: <phone id>`, and keeps its phone frame's edges (431 desktop connections). Audit (reviews/work/v131) covers them: zero unmapped controls, no dead ends, nothing unreachable.
- Fixes found while reviewing renders: side-panel buttons were squashed below 44px (flex:1 from the phone bar), now full height; nav links, chips, fields and icon buttons get a 44px minimum on desktop; the Paystack card window (s04b) now floats centred over the checkout page.
- Renders: `png-dt/<id>.png`. Montages: `montage-v131-desktop-01..11-<area>.png`.
- Build: `cd src && python3 gen_dt.py`, then add `pdt.html` before `tail.html` in the cat line.

## t123u: desktop review fixes (30 Nov 2026)
The owner approved the fixes in `DESKTOP-REVIEW-t123u.md` with decisions D1 to D6 (spec draft D-86 to D-90).
- **Sign-in (phone and desktop):**
  - a1 now offers Google, then "Email me a code", then "Use WhatsApp instead" (new a2w).
  - The a2 email also carries a one-click Sign in link (new a2l handles a link opened in another browser).
  - a2b's passkey is a small "Use a passkey" link, shown only when the device can use one.
  - a4 is now "Skip the code next time / Add a passkey".
  - a9 lists Google, Email code, WhatsApp code and "Passkey · Ama's iPhone".
  - Face ID wording is gone everywhere, replaced by "your device's fingerprint, face or PIN, or your phone".
- **Code entry:** the phone keypad is no longer drawn on desktop (a2-dt). Notes say "type or paste the whole code" and the browser can fill it in, with no "iPhone" wording.
- **Confirm it's you:**
  - new sx1 and sx2 (wrong or expired code), drawn over the new payout change (me2 "Change" → po1 → sx1 → po2: 24-hour hold, WhatsApp alert to the old number, "Not you? Freeze payouts").
  - Cancel event (m14), Delete account (da1) and Send invite (m11) now go through sx1.
- **Admin:** ad1 → ad1b (passkey or security key) → ad1c (authenticator code or recovery code). Email and WhatsApp codes don't work for admin.
- **m8 (phone and desktop):** every guest row has a visible ⋯ button and the swipe-only row is gone.
- **Desktop generator (`src/gen_dt.py`):**
  - no phone address pill (the thin browser bar stays);
  - the page behind a1, a4, a5, a11 and b12 is the desktop Discover, inert;
  - no second search box: the header holds the query on sr1 and sr2, and Help hides the header search;
  - the phone keyboard is dropped;
  - buttons are max 360px (side panels and dialogs full width; the desktop rules are copied into each desktop frame so they also hold when a frame is shown alone, rendered or captured);
  - "this device" wording, "Send the Wallet pass to my phone" and "Click the heart".
- **Files:**
  - `src/patch123.py` (one-time copy and structure edits in pC, p5b, p10, gen131, gen11);
  - `src/gen123.py` → `p123.html` (8 new frames: a2w, a2l, po1, sx1, sx2, po2, ad1b, ad1c);
  - plus the a9 WhatsApp row and shorter passkey label edited in pC.html directly;
  - backups in `backup-t123u/`.
- **Build:** `cat part1 pA pB pC pD p5a p5b p9 legacy p10 p11 p12 p13 p131 p123 pdt tail > index.html` (run gen11, gen131, gen123 and gen_dt first).
- **Counts:** 400 frames (215 phone app screens + 163 desktop + 22 board items), 516 phone connections plus 461 desktop connections. Audit zero issues. Desktop check: 0 targets under 44px and 0 buttons wider than 600px outside panels and dialogs.
- **Open gap:** there is no email-change screen yet (a9's Email row is read-only). The rule is recorded in D-87.
- **Figma:** not touched (Starter-plan MCP limit). `src/capture-phone.html` and `src/capture-desktop.html` are rebuilt and ready.

## t124u: change email (30 Nov 2026)
The owner approved adding the email-change screens (the gap left by t123u). Spec draft D-91 (amends D-87).
- **Way in:** the a9 Email row now has a chevron and opens **sx1e**, the Confirm it's you dialog over Settings. The code goes to the **current** email (ama.mensah@gmail.com), with "Send by WhatsApp instead" (+233 24 ••• 3456) or "Use a passkey" when the device can use one. A wrong or expired code uses sx2.
- **ec1 New email:** field, "We send a 6-digit code to the new email", "We also tell your old email, with a link to undo the change", Send code. **ec1e:** "This email is already used by another My Ticket account."
- **ec2 Check your new email:** 6-digit code to the **new** email, typed or pasted, browser fill-in, no drawn keypad; expires in 10 minutes; Resend in 0:42; Change link. **ec2e:** wrong or expired code, "2 tries left", Send a new code.
- **ec3:** back on Settings with the new email and the toast "Email changed to … We told your old email too."
- **ecm (email to the OLD address):** "Your email was changed", masked new address, time and device; button "Not you? Secure account" (7-day link).
- **ec4 Account secured** (opens from that link, no sign-in needed): old email back, new email removed, signed out on every device, payouts paused 24 hours for sellers; Sign in, Chat with support on WhatsApp.
- **Desktop:** sx1e-dt, ec1-dt, ec1e-dt, ec2-dt, ec2e-dt, ec3-dt, ec4-dt (routes /account/email and /account/secure). ecm is an email, so it has no desktop frame.
- Regenerating p131 also brought ph4 and ap1 (drawn from a9) up to date with the Email chevron and the t123u WhatsApp code row.
- **Files:** `src/gen123.py` row 40, the a9 Email row chevron in `pC.html`, `gen_dt.py` routes, `flowmap/flows131.py` t124u block; backups in `backup-t124u/`.
- **Counts:** 415 frames (223 phone app screens + 170 desktop + 22 board items), 541 phone connections plus 486 desktop. Audit zero issues; desktop check 0 small targets, 0 wide buttons.
- **Montage:** `montage-t123u-email-change.png`. Figma not touched.

## t127u: full-audit fix pass (30 Nov 2026, owner t130u)
All 72 findings in `FULL-AUDIT-t127u.md` are fixed or recorded; progress and tooling in `FIXPASS-PROGRESS-t127u.md`. Build: `src/build127.sh` (gen127 → fix127 + fixes127 + fixes127b → flows127 → gen_dt + dt127 → desktop131 → md131). Original part files are untouched; every change is a named, counted transform (`src/fix127.log`).
- **Tokens and dark (C-01…C-17):** `src/fix127.css` adds `--surface`, `--on-accent`, `--field-border`, `--ph`, `--danger` (dark #FF8A80), `--ink-2`, note tints and `--gold-ink`; inline light hexes became tokens. Fixed-theme screens (scanner, verdicts, live ticket, toasts, third-party mocks) never flip (D-92). Public footer is always #16120E. Result: 0 contrast failures in light and dark (was 314 light / 2,519 dark texts).
- **Copy (T-01…T-12):** Booking fee / Payment fee everywhere; all-in prices with decimals on every card; transfers close 1 hour before; packs + 1.95%; AT Money; "Featured"; "Help centre"; money never wraps.
- **Flow (F-01…F-20):** guest/neutral headers on desktop, Android Google Wallet (s06a, s07a, w1a), sign-in back to origin, ph2e/ph3e inline code errors, rows on ev1/ev2/ev3/b5, rp2 report form, m14 "Keep event", a10 Cancel, s04 back/close keep the hold (b1h), opener-aware back/close, s04d "Try another code", ct2 sent, admin next item, Save in place, Delete my data → da1, one email-code link on a2b, waitlist Undo.
- **Targets (S-01…S-07):** links, icon buttons, chips, steppers, FAQ rows ≥44px; fields don't shrink.
- **Duplicates / consistency (D-01…D-09, K-01…K-04):** one desktop header and footer, no clock, real routes, body Help link only on error states, "Sell tickets" wording, no X on desktop checkout, legacy wide frames archived (`src/archive127.html`, not built).
- **New frames:** b1s (event page below the fold: Lineup, Good to know, More from Kasa Collective, More like this in Accra), b1h, s03m, c1l, c1m, qp1, pl1, pl2, rp2, ct2, ph2e, ph3e, tst1, pw1a, s06a, s07a, w1a. Manage event (m0) gains Share kit, Promoter links, Lineup and Good to know; c1 gains "Runs over several days?"; es4 gains "Get QR poster".
- **Related rows rules (D-99):** More from {organiser} max 4 (Kasa has one other upcoming event, so one card shows); More like this in {city} max 6, next 30 days, max 2 per organiser, one labelled Featured card in slot 2; hidden when empty; not personalised; move up on sold-out/ended/cancelled pages.
- **Desktop layouts (37 frames, L-01…L-06):** discovery grid with a filter rail (b11, sr1, sr2, es3, nw1, sk1, b10, o1, a8); dashboards (s10 KPI tiles + chart + orders + right rail, m0 two-pane settings, ad2 big tiles); two-pane My tickets (a6, s07, mt1, mt2) with the live ticket on a dark card; b1-dt with More from in the left column, Lineup and Good to know, sticky ticket box and a More like this grid; docs layout with contents rail and 68ch prose (lg1–lg3, ck1, fq1, pr1, hp1); admin and organiser tables with a side panel (ad3, ad5–ad8, ad10–ad12, me1, me2, rp1, fe4, pl1).
- **Notes only:** ɛ/ɔ fall back to Inter (no font change, D-106); "Organiser pays the fees" after launch (D-105); WhatsApp number and social handles stay marked PLACEHOLDER; WhatsApp stays the secondary buy button (D-07).


### t127u B8 eyes-on fixes (2026-11-30)
- Dark-safe ink tiles (.inkfix) on a4, ad1b, m3: fixed #16120E with a #4A4038 ring in dark.
- Success icons use forest + white check (ct2), never note-ok + dark green.
- Desktop toasts sit at 800px from the top of the page (bottom of the first 900px viewport), never over the footer.
- Desktop related rows on b5/ev1-ev3 wrap into a 3x2 grid (max 540px column); b1-dt keeps its full-width 3x2 grid.
- Ink posters get a 1px #3A332B outline in dark so card edges stay visible.
- Board: st3 toast spec always dark; rs1 no longer names archived d2/e1; ds2 ink swatch ringed.

## t135u copy update (30 Nov 2026, owner "update")
Copy only, 14 frames: p1, p1-dt, m0c, m0c-dt (Featured unused days: Featured price only, Payment fee not refunded, D-122); s05b, s05b-dt, wa11, wa12, tw2, tw2-dt ("No money has been taken so far"; a late approval gives the ticket or the ticket price back, fees not refunded, D-110/D-122); lg3, lg3-dt (Fees line "never refunded, in any case"; new sections "Late or double payments" and "Featured (organisers)"; date 30 Nov 2026; phone lg3 uses the existing `.long` class so the page shows in full); lg2, lg2-dt (OpenAI named for automatic text and poster checks, D-125; date 30 Nov 2026). Source: `src/fixes135.py`, called from `fixes127.py`. Backup: `backup-t135u/`. Checks: contrast 0/0, small targets 0, flow unknown/dead-end/unreachable/unmapped 0. Montage: `montage-v131-t135u-refund-copy.png`.

## t136u organiser screens: no buyer phone or email (30 Nov 2026)
Owner: "Remove phone and email from organiser screens, keep last 4 digits at the gate" (D-118). m8 and m8-dt: phone tails removed from guest rows; search "Search name or code". m9 and m9-dt: phone and email removed; hint "Ask for the name on the ticket." Gate frames s12, sc4, s13c and rp1 unchanged. Source `src/fixes136.py` (called from `fixes127.py`); backup `backup-t136u/`. Checks: contrast 0/0, small targets 0, flow 0. Montage `montage-v131-t136u-guest-privacy.png`.

## t137u m9: backup code hidden from organisers (30 Nov 2026)
Owner "yes" (D-118): the "Backup code MT-7KQ4-92XF" row is removed from m9 and m9-dt guest detail. Added to `src/fixes136.py`; backup `backup-t137u/`. Checks: contrast 0/0, small targets 0, flow 0. Montage `montage-v131-t137u-guest-backup-code.png`.

## t138u · screens for the loophole decisions D-109 to D-133 (owner t138u "do that"), 30 Nov 2026

Pipeline: `src/gen138.py` → `p138.html` (added to fix127 PARTS and build127.sh), `src/fixes138.py` (called after fixes136), `flowmap/flows138_mod.py` (exec'd after flows127_mod). Backup: `backup-t138u/`.

**New phone frames (23):**
- Checkout: s05g (first payment still open, no second charge, D-110), s05c (still checking with MTN, "No money has been taken so far"), s06L (late approval, ticket issued), s06R (late approval, sold out, ticket price refunded, fees kept, D-122), s04x (organiser at sales limit, not charged, D-121).
- Messages: em6 (late-payment refund), em7 (charged twice, second ticket price refunded), em8 (security alert: passkey added), wa19 (WhatsApp late-payment refund).
- Account: a3v (WhatsApp code at sign-up, D-111), sx1p (confirm it's you before adding a passkey or setting a password, D-112).
- Tickets: s07m (weekend pass live ticket, no Wallet backup, D-113), t6 (transfer cancelled, D-114), t7 (not claimed by the cut-off, back with sender), pp0 (keep or refund from the public page: sign in or Find my tickets first, B-04).
- Organiser: m0f (free tickets running out), fp1 (pack picker, D-116), m8g (guest-list ticket, D-115), m4z (100% coupon), m10r (role permissions, D-117).
- Gate: sc0 (personal link + 6-digit code, D-120; phone only).
- Admin: ad14 (Automatic rules, D-124 to D-133), ad5f (new events flagged, D-128).
- Desktop: 18 new -dt frames (emails, WhatsApp and sc0 are phone only). s07m-dt uses the s07-dt two-pane layout.

**Changed frames:** s05 ("Approve only one prompt"), s05b ("Check payment status"), a3 (phone help line), a9 ("Add a passkey" row), s03m (weekend pass sold out because Saturday is full; Friday selected, GH¢ 217.75), c1m (sell-out, day boundary and Wallet rules), t3 (cut-off line, "Cancel transfer"), t4 (claim-by time), m8 (add guest icon), m10 (co-host text + "See details"), m11 (co-host line, link + code copy), gs1 (link + one-time code), ad2 (Automatic rules row), ad4 (name match automatic, Ghana Card by hand), ad5 (tabs, automatic line), ad6 (auto-release note, "frozen · needs you"), ad13 (8 checks, `.long`). Ticket and refund addresses use random tokens (`/t/k8Rz2QvX7m`, desktop `/tickets/k8Rz2QvX7m`, `/claim/Qm3vT9xLp2`): s06, s06a, pw1, pw1a, pp1–pp3 and their -dt. Desktop organiser nav no longer shows "Messages" (deferred).

**Checks:** contrast 0 light / 0 dark, small targets 0, graph unknown/no-in/no-out/unreachable/hub/self-loops all 0, unmapped controls 0, fix127 errors 0. Diff vs backup: only the frames above changed (desktop org frames only by the nav item and address tokens).

**Figma (t138u):** both captures resent to file AJNsqlKKJoUXt4C0KbZO57 with tab titles "My Ticket v13.1 phone" and "My Ticket v13.1 desktop". The phone page finished as node 78-2. The desktop page (capture a6273342…) was submitted but was still "processing" after about 25 minutes; check it in Figma. No nodes were deleted, so the older pages (64-2 and the earlier desktop page) are still there.

## t140u · gap screens (owner t140u "approve"), 30 Nov 2026
Pipeline: `src/gen140.py` → `p140.html`, `src/fixes140.py` (after fixes138), `flowmap/flows140_mod.py` (after flows138_mod); `app.js` gains the `refund` icon. Backup: `backup-t140u/`.
- New: s10f (free event dashboard, free tickets running out), rp1w (organiser refund in progress, safety stop), ad7w (admin: refund the rest), a9r (remove a sign-in method), a3ve (wrong sign-up code), m8d (guest-list download: name, ticket type, check-in). Each has a -dt.
- Changed: sx1p (scope + 10-minute skip), m10r (4 owner-only rows), m10 (co-host limits), ad7 ("Waiting for you" tab + safety-stop row). md1, md2, b1s now show the refund icon (no HTML change).
- Flow: +25 edges; a4→a5 relabelled (no code right after sign-in; em8 alert).
- Checks: contrast 0/0, small targets 0, graph all 0, unmapped 0, fix errors 0. Diff vs backup: only the frames above. Montage: `montage-v131-t140u-gaps.png`. Captures rebuilt, not sent to Figma.

## t141u · buyer "Refund in progress" (owner t141u "yes"), 30 Nov 2026
- New tk7 (+ tk7-dt): ticket state "Refund in progress", GH¢ 250.00 ticket price back to MoMo •• 0142, fees non-refundable, "within 14 working days after your refund is approved" (D-169; Paystack MoMo network 3–5 once sent, D-168; card timing open). Pipeline: gen141.py → p141.html, fixes141.py (no edits), flows141_mod.py. Backup: backup-t141u/.
- Flow: s07, s07a → tk7; tk7 → rc1, d1, hp1, tk3 (refund sent); rp1w → tk7 (system). Checks all zero; only tk7 and tk7-dt are new, nothing else changed. Montage: montage-v131-t141u-refund-in-progress.png.
- **Figma (t141u):** resent both captures to AJNsqlKKJoUXt4C0KbZO57 (tab titles "My Ticket v13.1 phone" / "My Ticket v13.1 desktop", boards include t138u–t141u). Phone landed as node 81-2, desktop as node 82-2. The earlier desktop capture a6273342… still reports "processing" after over an hour (no node id; probably stalled). Nothing deleted, so older captures (78-2, 72-2, 74-2, 64-2) are still in the file.

## t143u Figma resend (30 Nov 2026, Africa/Accra)
- The owner deleted the earlier screens; the current capture files (including tk7 / tk7-dt) were resent to file AJNsqlKKJoUXt4C0KbZO57.
- Phone (285 frames): node 87-2, https://www.figma.com/design/AJNsqlKKJoUXt4C0KbZO57?node-id=87-2 (capture 2a7f35de…).
- Desktop (204 frames): node 91-2, https://www.figma.com/design/AJNsqlKKJoUXt4C0KbZO57?node-id=91-2 (retry capture b392e2cc…).
- First desktop capture a8a250f7… stalled in "processing" for over 40 min and had not landed at last check. If it lands late, it would be a duplicate desktop board.

## t145u · docs, flow map Page, spec draft and agent briefs brought up to date (owner t145u "update everything that needs updating"), 30 Nov 2026
- No screen changed. Sources checked: capture-phone.html (285 frames) and capture-desktop.html (204 `-dt` + cover and design-system sections) match `flowmap/flowdata-v13.1.json` exactly (0 ids missing either way).
- FLOW-MAP.md regenerated by `flowmap/md131.py` (header now names Figma nodes 87-2 and 91-2; gaps table and "Added in t127u" / "Added in t138u–t141u" sections). Flow map Page updated to the same data (285 phone and board screens, 745 phone connections in 12 flows, the same gaps table).
- COMPONENTS.md, DESKTOP-PROGRESS.md, FIXPASS-PROGRESS-t127u.md, spec draft (`spec-update-v12/`) and agent briefs (`agents/`, regenerated by `agents/.genbriefs.py`) updated. Backup of every edited file: `/workspace/my-ticket/backups/t145u/`.
- Spec draft: D-63 (Cloudflare hosting) row added to DECISIONS-additions.md (now D-38 to D-141, 104 rows, no gaps); SPEC-changes.md gets the hosting section, D-numbers on the t134u and t140u lines, the closed open points (D-134, D-138, D-139, D-141) and the 87-2 / 91-2 counts; CLOUD-AGENT-BRIEF.md and PROMPT.txt cover D-38 to D-141. Not pushed. `spec/docs/SPEC.md` is a local copy of the repo, not the draft folder, so it was left unchanged.
- **Found, not fixed (needs the owner's go):** m8g and m8d (and m8g-dt, m8d-dt) still draw the old guest list behind their sheets, with buyer phone tails (024 ••• 3381, 055 ••• 0921, 027 ••• 4410) and "Search name, phone or code". That goes against D-118 (m8, m8-dt, m9 and m9-dt are already correct). The phone number in the m8g form (+233 20 111 2233) is the guest's number typed by the organiser, which is fine. Listed in the FLOW-MAP gaps table and on the Page.

## t146u · guest-list frames, free-ticket warning at 90, AT Money (owner t146s895), 30 Nov 2026
- **m8g, m8d (+ m8g-dt, m8d-dt):** the guest list behind the Add guest and Download sheets now matches m8 exactly: no buyer phone digits, "Search name or code", and the same header icons as m8 (Add guest, Scan, Download). D-118. Source: `src/fixes146.py`, run by `build127.sh`.
- **s17 (+ s17-dt):** the network choice "AT" now reads "AT Money" (D-143). The other choices on s17 stay "MTN" and "Telecel" (not changed, not asked). The small payment-logo badges in footers (d1, d1-dk and the desktop footers) still show the brand mark "AT", like "VISA"; owner to confirm.
- **Free-tickets warning (D-142):** shows once 90 of the free 100 are used. No frame change: m0f and s10f already draw the state at 92 of 100 ("8 left"), and no copy names the number 90.
- Checks: fix errors 0; contrast 0 pairs light and dark; small targets 0; unmapped controls 0; graph all 0 (no dead ends, nothing unreachable); trunc/off-right 0 on the changed frames. Diff vs `backups/t146u/src`: only m8g, m8d, s17 and their -dt frames changed (plus the board title on the two capture files). Flow data and FLOW-MAP connections unchanged. Montage: `montage-v131-t146u-guestlist-atmoney.png`.
- **Figma (t146u):** both capture files resent to AJNsqlKKJoUXt4C0KbZO57 with the same tab titles ("My Ticket v13.1 phone" / "My Ticket v13.1 desktop"; board titles now say t146u). Phone landed as node **97-2** (capture 82fa8dfc…). Desktop (capture 259eadd6…) was submitted and still processing when the Figma Starter-plan tool limit was reached, so its node id is not confirmed. Nothing deleted: 87-2 and 91-2 (t143u) are still in the file.

## t168u · hold from day one: payout copy, m18 Fixed QR (owner t168u "approve and make the drafts"), 1 Dec 2026
- **Payouts held (D-144 to D-149):** ticket money is held and paid by Paystack Transfer 72 hours after the event ends. Copy changed on d1, d1-dk, pr1, s17, s10, oe1, me2, m14, oe2, m0c, md1, ad2, ad6, rp1w, ad7w and their -dt frames (35 frames in total). Example payout date: Wed 23 Dec (event ends Sun 20 Dec 1 AM). s10 frame label is now "held payouts".
- **Next-day split kept dormant (D-149):** the pre-t168u split-mode versions of every changed frame are kept, hidden and unbuilt, in `src/p168-split.html` (ids `<id>-split`, written by `src/mksplit168.py`). They are not on the board, not in the capture files and not in Figma.
- **m18 (D-150):** "Rotating QR … On by default" plus a "Fixed QR" option for small, low-risk events. **m0-dt:** the VIP row is a normal ticket type (D-154).
- Source: `src/fixes168.py` (run by `fixes127.py`) and `src/dt127.py`. Log: `reviews/apply-t168-changelog.md`.

## t169u · Name on ticket (D-155), flow map refresh (owner t169u "approve"), 1 Dec 2026
- **Web checkout:** a "Name on ticket" field (example "Ama Mensah") sits above Email on s04, s04-dk, s04x, tw1 and tw2; the desktop twins s04-dt, s04x-dt, tw1-dt and tw2-dt follow through `gen_dt.py`.
- **WhatsApp:** new step **wa20** "Name on ticket", asked outright after the quantity (wa5 → wa20 → wa6). wa6 now shows the buyer's reply "Ama Mensah" and a "Name on ticket: Ama Mensah" line in the order. No desktop version (WhatsApp).
- Source: `src/fixes169.py` (run by `fixes127.py` after fixes168). Frames changed: s04, s04-dk, s04x, tw1, tw2, wa6 and s04-dt, s04x-dt, tw1-dt, tw2-dt; wa20 added. No other frame changed (text of all 490 frames compared with `backups/t169u`).
- **Checks:** fix errors 0. DOM audit light and dark: no new truncation, off-right, small text, small targets or contrast failures. wa20 shows the same WhatsApp chrome contrast notes as every wa frame. On the phone checkout sheets, the fee breakdown now starts below the fold of the scrolling sheet (it was already partly under the Pay bar before); the Pay button still shows the total.
- **Flow map:** `build127.sh` rerun; FLOW-MAP.md and `flowmap/flowdata-v13.1.json` regenerated (490 frames, 746 phone connections, 675 desktop connections, 64 screens without a desktop version). `flowmap/flows169_mod.py` adds wa20 and lists the m18 "Fixed QR" option as a control that stays on screen. Flow check (`reviews/work/v131`): unmapped controls 0, no dead ends, nothing unreachable. Gaps table: rows for t168u and t169u, spec row updated (pushed to PR #1), D-109 timing marked superseded.
- **Flow map Page** updated from the same data (screens, WhatsApp flow, gaps table, counts and Figma/spec status).
- **Figma:** not updated. The Figma Starter-plan MCP tool limit was reached on the first read call (1 Dec). Capture files are rebuilt and titled t169u (`src/capture-phone.html`, `src/capture-desktop.html`, no split frames) for when the limit allows. Boards 97-2 and 91-2 still show the t146u/t143u frames.

## t170 · free WhatsApp claims ask Name on ticket (owner t169s1138), 1 Dec 2026
- **Free path reuses wa20:** wa5 → wa20 → wa13 (was wa5 → wa13). wa20's label is now "name on ticket, paid and free (D-155)"; its content is unchanged.
- **wa13:** the buyer's reply is "Ama Mensah", the summary adds "Name on ticket: Ama Mensah", and the ticket card shows "Ama Mensah" under "Free · 2 tickets".
- Source: `src/fixes170.py` (after fixes169); flow: `flowmap/flows170_mod.py`. Only wa13 and wa20 changed (text of all 490 frames compared with `backups/t170`). Audit light and dark: no change in truncation, overflow, small text, targets or contrast. Flow check: unmapped 0, no dead ends. FLOW-MAP.md and the Flow map Page updated.
- Figma still not updated (Starter-plan tool limit).

## t174 · review t170u fixes: hold-mode screens, QR exposure, copy (owner t174u "Approve fixing everything on the list with your recommendations"), 1 Dec 2026
- **New hold-mode screens (S10, row 48):** oe4 payout sent email, po3 payout failed (role="alert"), db1 money owed, db2 dashboard with sales paused for a debt, db3 pay it back (MoMo prompt or payment link; the payment fee is a "TO CONFIRM" placeholder), oe5 freeze-in-4-days email, ad15 admin debts list (Send reminder, Freeze (owner)). Desktop twins po3-dt, db1-dt, db2-dt, db3-dt, ad15-dt; the emails have none. Source `src/gen174.py` → `p174.html`.
- **No subaccounts on screens (B3):** s17, s18, ad4 (+ -dt) now say "Paystack Transfer recipient". oe3 and md2 say refunds come out of the ticket money we hold for the event. ds marks the wrong-zone banner "Later: zones are deferred (D-48)".
- **Money copy:** rp1w and ad7w take debt only from released money (S2, D-159); lm1, s10, s16, s18, sp2, ad8, ad4 use the new clean-event rule (S8, D-161); ad14 has "Payout release · D-145" and a passkey "Pause all payouts" switch, ad2 "8 rules on" and a Money owed row (S9, S10); tk7 and buyer MoMo refund copy "within 14 working days" / after approval (D-169); em7 and lg3 refund duplicate charges in full (S23, D-162).
- **Buyer copy:** "Includes GH¢ 21.80 fees · fees are non-refundable" above Pay on s04, s04-dk, s04x, tw1, tw2 (phone only; desktop twins already show the full total card) (S17); t4 asks "Your name" (S16); s05/s05g say the steps are for MTN, s05b "about 3 minutes" (S24, other networks uncertain); fm4 "If we have tickets, we've sent a code" (S31); sx1p skip only after Google, email code or passkey sign-in (S21).
- **QR exposure:** s07, s07a, s07-dk, s07m hide the backup code behind "Show backup code", drop the 6-digit number (N8) and say "Turn your brightness up and show this live screen" (S19, S32); wa10, wa13, wa15 show the poster thumbnail, not a QR picture (S20); m18 adds "a screenshot gets in once: the first scan wins" and the lock-once-on-sale note (S18).
- **Other copy (S22, S32, N4, N6, N12):** m10r guest list for co-hosts, owner-only "Add free guest-list tickets"; m11 "Scan tickets only, at every gate"; m9 T-shirt row removed; a3v sign-in with a WhatsApp code; c1 adds Comedy and Sports and the payout-date helper; m0, m0-dk "4 types" and m0-dt VIP GH¢600 → 650.18 plus Crew of 4; b9 "we can pause sales"; sr1 label.
- **Readability (N1, N2):** p1 "N left" and "Full" and the b11 Featured badge at 12 px; d1 "Women in Business Summit" and the ad7 safety-stop title wrap instead of clipping.
- Source: `src/fixes174.py` (after fixes170), `src/gen174.py`, `src/gen_dt.py` (drops `data-phone-only` lines on desktop), `src/dt127.py` (m0-dt rows). Flow: `flowmap/flows174_mod.py`. 12 frames added, 78 changed text (text of all frames compared with `backups/t174`).
- **Checks:** fix errors 0. Flow audit: 0 unmapped controls, no dead ends, nothing unreachable (771 phone, 700 desktop connections, 66 screens without a desktop version). DOM audit light and dark: the d1 and ad7 cut-offs are gone; new frames show only the same notes as their neighbours (email avatar "MT", desktop footer links and address bar); no new truncation, overflow or below-the-fold controls.
- Figma still not updated (Starter-plan tool limit); the HTML board is the source of truth (D-166).
