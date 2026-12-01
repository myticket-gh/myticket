# Desktop pass (t120u) progress

Goal: full 1440 desktop frame `<id>-dt` for every app screen on the v13.1 board (design only).

## Approach
- Generator: `src/gen_dt.py` reads the phone frames from `src/index.html` (built without desktop), converts each to the Luma-style desktop shell, writes `src/pdt.html`. Board = phone parts + `pdt.html` + tail.
- Shell: browser chrome + `.dnav` (public / organiser / admin variant) + page title row + content (one column 760/960, or two columns with a right side panel when the phone frame has a bottom action bar) + footer (full public footer on buyer/public pages, slim one-line footer on organiser/admin tools).
- Sheets -> centred dialogs over the dimmed page; alert dialogs stay centred; toasts stay (bottom centre).
- Skipped (phone-only by nature): WhatsApp chat (wa*), emails (s08, em*, oe*, wo3), gate scanner camera screens (s12, s13*, sc1-sc6, sc8), Wallet passes (w2, gw1), iPhone Add to Home Screen tip (pw1), deferred screens (o2, b4, m6, m7, m12, m17, s13d). d1-dt and b1-dt are built from the existing wide d2 / e1.
- Flow data: desktop rows (area same, desktop flag) + derived desktop edges in `desktop_edges`; audit scripts extended.

## Status
- [x] generator written (src/gen_dt.py -> src/pdt.html, 155 frames; dt-list.json lists frames + skipped)
- [x] batch render + review
- [x] flow data + audit (flowmap/desktop131.py after flows131.py; audit scripts extended, zero issues)
- [x] docs, briefs, spec line, Page
- [x] Figma capture

## Modes
- Sheets -> centred dialog (560 wide) over a dimmed page; alert dialogs centred 440; toasts bottom centre.
- PAGE (sheet becomes the page, total + pay move to the right panel): s03, s04, s04b, s04d, tw1, tw2.
- DRAWER (right side panel 480): b12 filters, m2 ticket type, m9 guest detail.
- DROPDOWN (from the avatar): a5 account menu.
- Bottom action bars -> sticky right side panel (380) in a 1120 two-column layout.

## Rebuild
```
cd src && python3 gen_dt.py && cat part1.html pA.html pB.html pC.html pD.html p5a.html p5b.html p9.html legacy.html p10.html p11.html p12.html p13.html p131.html pdt.html tail.html > index.html
cd /workspace/my-ticket/flowmap && python3 flows131.py && python3 desktop131.py && python3 md131.py
```

## Status (29 Nov 2026, 22:xx GMT)
- 155 frames generated, rendered (png-dt/) and reviewed in 11 area montages. Fixes: s04b Paystack window, squashed side-panel buttons, 44px minimum targets (script check: 0 under 44px).
- Flow data: 384 rows (155 desktop), 431 desktop edges; audit zero issues.
- Docs: DESIGN-NOTES, COMPONENTS (Desktop), FLOW-MAP, briefs, spec draft line (not pushed).
- Figma: single merged capture stalled in processing (> 35 min), so split into two pages. Phone page done: node 64-2. Desktop page submitted (capture fde1da5d…), still converting when the Figma Starter-plan MCP call limit was hit; confirm it in Figma. Page names may need renaming by hand to 'v13.1 phone' / 'v13.1 desktop'.

## t123u fixes (30 Nov 2026)
- [x] Review fixes applied (see DESKTOP-REVIEW-t123u.md, DESIGN-NOTES t123u). Desktop frames now 163 (8 new: a2w, a2l, po1, sx1, sx2, po2, ad1b, ad1c). Still 52 phone screens with no desktop version.
- [x] Figma recapture of both pages: done t143u (30 Nov 2026). Phone board node 87-2 (285 frames), desktop board node 91-2 (204 frames) in file AJNsqlKKJoUXt4C0KbZO57. (Earlier partial sends 64-2, 72-2, 74-2, 78-2, 81-2, 82-2 were deleted by the owner before t143u (owner report, not checked in Figma); a stalled first desktop capture a8a250f7… may still land later as a duplicate.)

## t127u fix pass (30 Nov 2026)
- 179 desktop frames (was 163/170): new s03m, c1l, c1m, qp1, pl1, rp2, ct2, ph2e, ph3e; phone-only: s06a, s07a, w1a, pw1a, b1s, b1h, pl2 (listed with reasons in `src/dt-list.json`).
- Archived legacy wide frames d2, e1, wd1–wd5 (`src/archive127.html`); d1-dt and b1-dt are still cloned from d2/e1 but get the standard header and footer (K-01, T-12).
- Layouts: 37 frames use purpose-built desktop layouts (`src/dt127.py` LAYOUT, see DESIGN-NOTES t127u). Routes: one real URL per page (K-03).
- Audits: 0 contrast failures light and dark, 0 targets under 44px, flow map 0 dead ends / 0 unmapped controls.

## t138u–t141u (30 Nov 2026)
- 204 desktop frames (was 179): +18 in t138u (s05g, s05c, s06L, s06R, s04x, a3v, sx1p, s07m, t6, t7, pp0, m0f, fp1, m8g, m4z, m10r, ad14, ad5f), +6 in t140u (s10f, rp1w, ad7w, a9r, a3ve, m8d), +1 in t141u (tk7). Phone-only by nature: em6, em7, em8, wa19, sc0.
- 63 phone screens have no desktop version (listed in `src/dt-list.json` and `flowmap/flowdata-v13.1.json` local.desktop_skipped).
- Desktop connections: 675. Organiser desktop nav no longer shows Messages (t138u).

## t146u (30 Nov 2026)
- m8g-dt, m8d-dt and s17-dt changed (guest list as m8-dt, "AT Money"); still 204 desktop frames, 63 without.
- Figma: phone board resent as node 97-2. Desktop board resent (capture 259eadd6…), still processing when the Figma Starter-plan tool limit was reached, so its node id is not confirmed yet. Until then node 91-2 (t143u) is the latest confirmed desktop board; it lacks the three t146u desktop fixes. Older boards 87-2 and 91-2 were not deleted.

