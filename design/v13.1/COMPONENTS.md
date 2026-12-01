# My Ticket v13.1 components

Tokens: `tokens.css` / `tokens.json` (light + dark). Fonts: Syne (display), Inter (text), JetBrains Mono (numbers, codes).

| Component | Class | States |
|---|---|---|
| Button primary | `.btn.btn-primary` | default, :active (pressed), busy (`aria-busy`, spinner, one tap only), disabled (`.btn-disabled`, `aria-disabled`) |
| Button secondary / quiet / small | `.btn-secondary`, `.btn-quiet`, `.btn-sm` | same as above |
| Google button | `.gbtn` | default, :active |
| Text field | `.field` | empty, focused (2px ink), error (2px #9C1C14 + inline message `role=alert`), disabled. 16px text |
| Code field | `.otp` | `inputmode=numeric`, `autocomplete=one-time-code`, paste fills all boxes; error and expired states (cx1-cx3) |
| Card / flat / option card | `.card`, `.flat`, `.optcard(.sel)` | default, selected |
| Radio / toggle / chip / tabs | `.radio(.on)`, `.toggle(.on)`, `.chip(.on)`, `.tabs` | on/off, focus ring |
| Row with chevron | `.menu-i`, `.hub`, `.lrow` | default, :active, disabled |
| Badge | `.badge` + `b-sand/b-gold/b-forest/b-red` | Featured label uses `.spons` "Featured" |
| Sheet | `.sheet` + `.scrim` | focus trap, close returns focus to opener, `overscroll-behavior:contain`, becomes centred dialog at 768+ |
| Dialog | `.dialog` (`role=alertdialog`) | timer warnings (tw1, tw2) |
| Toast | `.toast` (`role=status`) | 4 s, above bottom bar |
| Offline banner | ink bar + wifioff icon (`role=status`) | buyer (nw1) and organiser cached figures (st1) |
| Skeleton | `skel` blocks | loading > 300 ms |
| Empty state | `empty()` pattern | icon + line + one action (st2) |
| Desktop shell | `.desk`, `.chrome`, `.dnav`, `.dwrap` | wide Luma layout at 768+ (rs1 and the `<id>-dt` frames; the old wide frames wd1-wd5, d2, e1 are archived since t127u) |
| Theme | `.theme-dark` / `[data-theme]` | System (default), Light, Dark (ap1) |

Global rules: back = previous screen in history; closing a sheet = its parent; deep links with no history fall back to the named screen. Help link sits at the bottom of content on every form. Sticky bars never cover a focused field.

## Desktop (t120u, 1440 wide; frames `<id>-dt` are the source of truth for 768+)
| Component | Class / where | Rules |
|---|---|---|
| Desktop header | `.dnav` | On every desktop frame. Public: logo, Discover, My tickets, city menu, search, Sell tickets, Sign in (signed out) or avatar "Ama". Organiser: Organiser badge, Dashboard, Events, Payouts, Featured, View as buyer, organiser avatar (Messages removed t138u, deferred feature). Admin: dark bar (#16120E) with "INTERNAL · OWNER ONLY" badge, Today, Organisers, Reports, Payouts, Featured, Users, Audit log, owner avatar (Refunds, Staff and Automatic rules open from the ad2 dashboard rows); link colours #F7F2EA (on) and #BDB2A3. Checked against capture-desktop.html t145u: 56 organiser and 18 admin frames |
| Public footer | `footer.dfoot` (full) | Public and buyer pages (Buyer discovery, Event page, Account and auth, Tickets, Checkout, Legal, Help and public pages). Ink background. Columns: Discover (Browse events, This weekend, Free events, Find my tickets), Cities (Accra, Kumasi, Tema, Takoradi), Organisers (Sell tickets, Pricing, Get featured, Gate scanner), Help (Help centre, FAQs, Contact us, Refund policy, Report an event), Legal (Terms, Privacy, Cookies, Delete my data). Social chips IG, X, TikTok, WhatsApp (handle @myticket.gh is a PLACEHOLDER), "© 2026 My Ticket · Accra · Kumasi · Tema · Takoradi", pay logos MTN MoMo, Telecel, AT, VISA, Paystack |
| Slim footer | `footer.dfoot` (slim) | Organiser, Featured, Gate scanner and Admin tools: one 56px line, "© 2026 My Ticket" left; Help centre, Terms, Privacy, Contact us right |
| Page column | main | 760 wide for forms and lists; 1040 for discovery, organiser and admin lists; 1120 two-column when the phone screen has a bottom bar |
| Side panel | `aside.card`, sticky, 380 wide | Replaces the phone bottom action bar: totals and the main buttons sit here, buttons full width, 44px+ |
| Checkout page | s03, s04, s04b, s04d, tw1, tw2 | The checkout sheet becomes the page; everything from "Total" down moves into the side panel |
| Drawer | right, 480 wide, under the header | Filters (b12), ticket type editor (m2), guest detail (m9) |
| Dropdown | from the avatar, 380 wide | Account menu (a5) |
| Dialog | centred, 560 wide, scrim | Every other sheet. Alert dialogs (`.dialog`) centred 440; third-party popups (Paystack card window, s04b) centred 440 |
| Toast | bottom centre, 440 | Same copy and 4 s timing as phone |
| Touch targets | `section.dt` | 44px minimum for nav links, chips, fields, icon buttons and panel buttons (checked by script: 0 under 44px) |

## t123u additions
| Component | Where | Rules |
|---|---|---|
| Sign-in options | a1 (sheet / desktop dialog) | Order: Continue with Google → Email me a code → Use WhatsApp instead → More options (password, "Use a passkey"). The passkey link and browser autofill appear only when WebAuthn conditional UI reports support. Never write "Face ID"; say "your device's fingerprint, face or PIN, or your phone" |
| Code field `.otp` (desktop behaviour) | a2, a2w, ph2, ph3, cx1, cx2, fm2, t4b, sx1, sx2, ad1c | 6 boxes, `inputmode=numeric`, `autocomplete=one-time-code`; type with the keyboard (Backspace and arrows move between boxes), paste the whole code into any box, auto-submit on the 6th digit, error below the boxes. No on-screen keypad on desktop |
| Confirm it's you | sx1, sx2 (phone sheet, desktop centred dialog 560) | Title "Confirm it's you", what it's for, code boxes, "Works for 10 minutes, for this change only", "Send by WhatsApp instead", "Use a passkey" (when supported), primary Confirm. Wrong or expired: error plus "Send a new code" |
| Hold notice | po2 | Badge "Held 24 hours", new account masked, alert sent to the old number, red quiet button "Not you? Freeze payouts" |
| Admin second step | ad1b, ad1c | Passkey or security key primary; text links to authenticator app and recovery code; "Email and WhatsApp codes never work for admin" |
| Row menu | m8 `.guest` + `.iconbtn` (dots, aria-label "More for <name>") | Every list row with hidden actions shows a visible ⋯; swipe is only a phone shortcut |
| Desktop header search | `.dnav` | One search box. On /search it holds the query with a clear ×; hidden on Help (page has "Search help") |
| Desktop buttons | `section.dt main .btn` | Max 360px, content width; full width only in side panels and dialogs; centred in centred empty states |
| Page behind a desktop modal | `[inert][aria-hidden]` wrapper | Desktop Discover, inert, under the scrim (a1, a4, a5, a11, b12) |

## t124u additions (change email)
| Component | Where | Rules |
|---|---|---|
| Confirm it's you, email change | sx1e (same dialog as sx1) | Code to the **current** email; WhatsApp to the account phone or a passkey as alternatives; 10 minutes, this change only; wrong or expired → sx2 pattern |
| Email field with taken error | ec1, ec1e | `type=email`, `autocomplete=email`; error under the field with role=alert: "already used by another My Ticket account" |
| New-email code | ec2, ec2e | Same `.otp` rules as D-86 (keyboard, paste, one-time-code, auto-submit, no keypad); Change link back to ec1; resend timer, then "Send a new code" |
| Security notice email | ecm | Sent to the old address: masked new address, time, device, primary "Not you? Secure account" (7-day single-use link) |
| Account secured | ec4 | Signed-out page: what we undid as check rows, Sign in primary, support quiet |

## t127u additions (30 Nov 2026)
- **Tokens:** `--surface`, `--on-accent`, `--field-border` (#8C8170 / dark #7A6E60), `--ph` (#786D5F / #9A8F80), `--danger` (#9C1C14 / #FF8A80), `--ink-2`, `--note-warn|ok|amber|danger`, `--gold-ink`. Classes: `.always-dark` (fixed theme), `.mock-3p` (drawing of another app), `.dimmed` (dims poster/image only, text stays readable), `.on-ember-sm` (#FFF on #B93A19 for small text on ember).
- **Related card** (`.rcard`): poster 156px phone / 240px desktop, date (ember-deep), name (2 lines), venue, all-in price; optional `.spons` "Featured". **Related row** (`.rel`): title + "See all" + horizontal cards; privacy line "Never based on what you browse".
- **Lineup row:** round artist image 52px, name, role, set time. **Good to know row:** icon, small label, value; 2 columns on desktop.
- **Toast:** always #16120E with #F7F2EA text, gold icon and action ("Undo", "See saved"); 4 s, 8 s with Undo; `role=status`.
- **Filter rail (desktop):** 250px sticky; City chips, When radios (rows ≥44px), Price chips, Type chips, "Clear all".
- **Grid card (desktop):** 250px poster, date, name, venue, price or status badge; 3 columns with the rail, 4 without.
- **KPI tile:** `.stat` 32–40px mono value + sub line. **Data table:** card with header row, 1.5px row lines, selected row on sand; side panel 340–380px ("Selected", actions, "After an action, the next item in this queue opens here").
- **Two-pane My tickets:** 420px list (selected card outlined) + live ticket on a #16120E card.
- **Docs layout:** 240px "On this page" rail (sticky), prose max 68ch, "Still stuck?" card on the right.
- **Share kit poster:** A4 preview with poster art, date and venue, QR and short link.

## t138u–t141u additions (30 Nov 2026; patterns only, see the frames for exact copy)
| Pattern | Where | Rules |
|---|---|---|
| One payment at a time | s05g, s05c, s06L, s06R | While a MoMo prompt is open, Resend and Pay another way don't start a second charge (s05g "Your first payment is still open"); s05c says "No money has been taken so far" until the outcome is final; a late approval issues the ticket (s06L) or refunds the ticket price only, fees never refunded (s06R) |
| Sales-limit refusal | s04x | Shown before charging; nothing is taken |
| Confirm it's you before a sign-in change | sx1p, a9r (after sx1 / sx2) | Before adding a passkey, setting a password or removing a sign-in method; skipped within 10 minutes of signing in; an alert email (em8) always goes out. The email code can't be removed |
| Phone check at sign-up | a3v, a3ve | Same `.otp` field and rules as a2 / a2w; wrong code shows tries left, Send a new code and Change number |
| Roles table | m10r | What owner and co-host can do; owner-only rows: date, cancel, Featured, payouts, prices, visibility, WhatsApp sales, scanner unlock |
| Organiser privacy | m8, m9, m8d | Buyer name and ticket type only; no phone, email or backup code; download = Name, Ticket type, Checked in (m8g and m8d draw the same list behind their sheets since t146u) |
| Free tickets running out | m0f, s10f, fp1 | Shown when the free 100 is nearly used (D-142, owner t146u: from 90 of the free 100; drawn at 92 of 100), "Add a pack"; packs GH¢ 25.50 / 50.99 / 76.49 / 127.49 include the 1.95% payment fee and aren't refunded |
| Refund in progress | rp1w (organiser), ad7w (admin), tk7 (buyer) | Ticket price only, "Fees are non-refundable"; buyer timing "usually takes up to 5 working days" is a placeholder until Paystack confirms; tk7 becomes tk3 when sent |
| Automatic rules list | ad14 | One row per rule with an on/off switch; rules only approve or hold, never refuse, freeze, cancel or move money; turning a rule off asks for the passkey; automatic actions show as System in the audit log (ad11) |
| Gate staff link | sc0 | Personal link plus a 6-digit code on first open; no account |
| Random addresses | s06, s06a, pw1, pw1a, pp1–pp3 (+ `-dt`) | Ticket and refund links use random tokens, never part of the backup code |
| Refund icon | app.js `refund` | Used on md1, md2, b1s |
