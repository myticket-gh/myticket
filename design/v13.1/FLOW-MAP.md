# My Ticket · screen flow map (v13.1)

Source: `/workspace/my-ticket/designs/v13.1/src` (Figma: file AJNsqlKKJoUXt4C0KbZO57, phone board node 97-2 (sent t146u), desktop board node 91-2 (sent t143u; the t146u desktop resend 259eadd6 is unconfirmed). The t168u to t174u frame changes are not in Figma yet (the Figma Starter-plan tool limit was reached on 1 Dec); the local HTML board is the source of truth (D-166)). 502 frames (275 phone app screens + 209 desktop frames (`<id>-dt`, 1440 wide) + 18 board items: cover, design system, accessibility, states, tokens and responsive specs, dark variants, toasts). 771 phone connections in 12 flows, plus 700 desktop connections (each desktop frame keeps its phone frame’s edges). 66 screens have no desktop version (see DESKTOP-PROGRESS.md). No dead ends and no unmapped controls (audit: reviews/work/v131).

**Back rule (all screens):** back = the previous screen in history; closing a sheet or dialog = its parent screen; a deep link with no history falls back to the screen named on the arrow. Arrows are drawn only where history is ambiguous: s07 for a guest goes back to fm1 (signed in: a6); after "Pay by link" from WhatsApp, s06 does not offer a way back to the chat.

Each arrow is a tap or a system event. Sheets and dialogs open over their parent. Deferred frames (b4, m17, s13d, o2, m6, m7, m12) stay on the board with their entry points removed.

## 1. Discovery and search

```mermaid
flowchart LR
  o1["o1 · First visit · pick your city (one step, skippable) ·"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  sk1["sk1 · Loading skeleton · Discover"]
  nw1["nw1 · Offline banner · Discover (cached)"]
  a6["a6 · My tickets · Upcoming"]
  b12["b12 · Filters sheet · opened from the Discover search bar "]
  sr1["sr1 · Search results · all-in prices with decimals"]
  sr2["sr2 · Search · no results (try another city or date)"]
  es3["es3 · Empty · city with no events"]
  b11["b11 · Category page · Music in Accra, with filters"]
  b1["b1 · Event page · calendar, share, save"]
  b10["b10 · Host profile · upcoming and past (no Follow at launc"]
  c1["c1 · Create event · full length (start + end, rich descri"]
  fm1["fm1 · Find my tickets · enter email or phone"]
  lg1["lg1 · Legal · Terms of use"]
  lg2["lg2 · Legal · Privacy (Ghana Data Protection Act, 2012)"]
  lg3["lg3 · Legal · Refund policy (ticket price only)"]
  a1["a1 · Sign-in sheet · one sheet for buyers and organisers"]
  ev6["ev6 · Event not found (404)"]
  b8["b8 · Report an event · reasons sheet"]
  o1 -->|"Skip / Continue to events"| d1
  d1 -->|"slow load"| sk1
  sk1 -->|"loaded"| d1
  d1 -->|"no connection"| nw1
  nw1 -->|"My tickets / account icon (signed in) or sign-in sheet a1"| a6
  d1 -->|"filter button"| b12
  b12 -->|"Show events"| d1
  d1 -->|"type search"| sr1
  sr1 -->|"0 results"| sr2
  sr2 -->|"try city / date chip"| d1
  d1 -->|"city has no events"| es3
  es3 -->|"Browse Accra / next weekend"| d1
  d1 -->|"category chip / category chip (Concert, Church, Party, Conference)"| b11
  b11 -->|"Filters"| b12
  d1 -->|"event card"| b1
  sr1 -->|"result"| b1
  b11 -->|"event row"| b1
  d1 -->|"host name"| b10
  b10 -->|"event row"| b1
  d1 -->|"Sell tickets"| c1
  d1 -->|"footer: Find my tickets"| fm1
  d1 -->|"footer: Terms"| lg1
  d1 -->|"footer: Privacy"| lg2
  d1 -->|"footer: Refund policy"| lg3
  d1 -->|"Sign in"| a1
  es3 -->|"account icon (signed in) or sign-in sheet a1"| a6
  ev6 -->|"account icon (signed in) or sign-in sheet a1"| a6
  sk1 -->|"account icon (signed in) or sign-in sheet a1"| a6
  b10 -->|"··· Report or block organiser"| b8
  nw1 -->|"cached event row"| b1
```

## 2. Event page and its states

```mermaid
flowchart LR
  b1["b1 · Event page · calendar, share, save"]
  sk2["sk2 · Loading skeleton · event page"]
  s03["s03 · Choose tickets · sheet step 1 (squad tier)"]
  b2["b2 · Add to calendar · from event page or ticket"]
  b3["b3 · Share an event · WhatsApp first"]
  a8["a8 · Saved events"]
  b8["b8 · Report an event · reasons sheet"]
  b9["b9 · Report sent · thanks + block option"]
  b10["b10 · Host profile · upcoming and past (no Follow at launc"]
  b5["b5 · Sold out · join the waitlist (no counters) · related"]
  b6["b6 · You're on the waitlist"]
  ev1["ev1 · Event state · sales ended · related rows move up (t1"]
  ev2["ev2 · Event state · event ended (past) · related rows move"]
  ev3["ev3 · Event state · cancelled (refund note) · related rows"]
  ev4["ev4 · Event state · postponed (new date)"]
  ev5["ev5 · Event state · private link (unlisted)"]
  ev6["ev6 · Event not found (404)"]
  sp1["sp1 · Sales paused · buyer view on event page"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  fm1["fm1 · Find my tickets · enter email or phone"]
  sr1["sr1 · Search results · all-in prices with decimals"]
  b1s["b1s · Event page · full scroll: lineup, Good to know, More"]
  b1h["b1h · Event page · back from checkout, tickets still held "]
  s04["s04 · Checkout · sheet step 2 (MoMo first, guest)"]
  s07["s07 · Live ticket · rotating QR · iPhone (Android: s07a)"]
  pp3["pp3 · Date changed · ticket kept"]
  s03m["s03m · Choose tickets · festival over 3 days: weekend pass "]
  b1 -->|"slow load"| sk2
  sk2 -->|"loaded"| b1
  b1 -->|"Get tickets"| s03
  b1 -->|"Calendar"| b2
  b1 -->|"Share"| b3
  b1 -->|"Save toggles in place · toast 'See saved' opens Saved"| a8
  b1 -->|"··· Report"| b8
  b8 -->|"Send"| b9
  b1 -->|"host card"| b10
  b1 -->|"sold out"| b5
  b5 -->|"Join waitlist"| b6
  b6 -->|"Back to event"| b1
  b1 -->|"sales ended"| ev1
  b1 -->|"event ended"| ev2
  b1 -->|"cancelled"| ev3
  b1 -->|"postponed"| ev4
  b1 -->|"private link"| ev5
  b1 -->|"bad link"| ev6
  b1 -->|"organiser cap hit"| sp1
  sp1 -->|"Join waitlist"| b6
  ev4 -->|"Get tickets"| s03
  ev5 -->|"Get tickets"| s03
  ev2 -->|"More from host / More from Kasa Collective: See all"| b10
  ev3 -->|"Find other events / Browse events / Find other events / close"| d1
  ev6 -->|"Browse events"| d1
  ev6 -->|"Find my tickets"| fm1
  b2 -->|"Add / close"| b1
  b3 -->|"Share / close"| b1
  b9 -->|"Done"| b1
  b5 -->|"event card in More from Kasa / More like this / close"| b1
  b5 -->|"More from Kasa Collective: See all"| b10
  b5 -->|"More like this in Accra: See all"| sr1
  ev1 -->|"event card in More from Kasa / More like this"| b1
  ev1 -->|"More from Kasa Collective: See all"| b10
  ev1 -->|"More like this in Accra: See all"| sr1
  ev2 -->|"event card in More from Kasa / More like this"| b1
  ev2 -->|"More like this in Accra: See all"| sr1
  ev3 -->|"event card in More from Kasa / More like this"| b1
  ev3 -->|"More from Kasa Collective: See all"| b10
  ev3 -->|"More like this in Accra: See all"| sr1
  b1s -->|"event card in More from Kasa / More like this / back to top / back"| b1
  b1s -->|"More from Kasa Collective: See all"| b10
  b1s -->|"More like this in Accra: See all"| sr1
  ev1 -->|"Browse events / Find other events / close"| d1
  ev2 -->|"Browse events / Find other events / close"| d1
  b1 -->|"scroll down: lineup, Good to know, related rows"| b1s
  b1s -->|"Get tickets"| s03
  b1s -->|"Report this event"| b8
  b1s -->|"Share"| b3
  b1h -->|"Continue (held tickets)"| s04
  b1h -->|"Get tickets"| s03
  b1h -->|"timer ends: hold released"| b1
  b1h -->|"slow load"| sk2
  b1h -->|"Calendar"| b2
  b1h -->|"Share"| b3
  b1h -->|"Save toggles in place · toast 'See saved' opens Saved"| a8
  b1h -->|"··· Report"| b8
  b1h -->|"host card"| b10
  b1h -->|"sold out"| b5
  b1h -->|"sales ended"| ev1
  b1h -->|"event ended"| ev2
  b1h -->|"cancelled"| ev3
  b1h -->|"postponed"| ev4
  b1h -->|"private link"| ev5
  b1h -->|"bad link"| ev6
  b1h -->|"organiser cap hit"| sp1
  b2 -->|"close (opened from the ticket)"| s07
  b2 -->|"close (opened from pp3)"| pp3
  b3 -->|"close (opened from the ticket)"| s07
  b1 -->|"Get tickets (event over several days)"| s03m
```

## 3. Checkout and payment

```mermaid
flowchart LR
  s03["s03 · Choose tickets · sheet step 1 (squad tier)"]
  s04["s04 · Checkout · sheet step 2 (MoMo first, guest)"]
  s04b["s04b · Pay by card · Paystack secure popup"]
  s05["s05 · Payment pending · approve on phone"]
  s06["s06 · Payment confirmed · iPhone (Android: s06a)"]
  s05b["s05b · Payment not approved · error state"]
  nw2["nw2 · Network error · checkout retry"]
  a12["a12 · After paying as a guest · save tickets to an account"]
  s07["s07 · Live ticket · rotating QR · iPhone (Android: s07a)"]
  w1["w1 · Add to Apple Wallet · iPhone · backup pass explainer"]
  pw1["pw1 · Add to Home Screen tip · iPhone Safari (after first "]
  s08["s08 · Ticket email · mobile mail app"]
  a2["a2 · Email code · 6 digits, no password needed"]
  a1["a1 · Sign-in sheet · one sheet for buyers and organisers"]
  em2["em2 · Buyer email · waitlist offer (1 hour to pay)"]
  wo1["wo1 · Waitlist offer · pay within 1 hour (countdown)"]
  wo3["wo3 · WhatsApp · waitlist offer message"]
  wo2["wo2 · Waitlist offer · expired"]
  b1["b1 · Event page · calendar, share, save"]
  b6["b6 · You're on the waitlist"]
  s04c["s04c · Checkout · coupon sheet, applied (from s04 'Have a c"]
  s04d["s04d · Checkout · coupon not accepted (wrong, expired, used"]
  tw1["tw1 · Hold ending soon · 2 minutes left (over s04, extend "]
  tw2["tw2 · Hold ended · start again"]
  s06a["s06a · Payment confirmed · Android (Add to Google Wallet → "]
  s07a["s07a · Live ticket · Android (Add to Google Wallet → gw1) ("]
  w1a["w1a · Add to Google Wallet · backup pass explainer, Androi"]
  pw1a["pw1a · Add to Home Screen tip · Android Chrome (after first"]
  b1h["b1h · Event page · back from checkout, tickets still held "]
  s03m["s03m · Choose tickets · festival over 3 days: weekend pass "]
  s05g["s05g · Checkout · payment already open (no second charge, D"]
  s05c["s05c · Checkout · still checking with MTN (D-110)"]
  s06L["s06L · Paid · MoMo approval came late, tickets left (D-110)"]
  s06R["s06R · Paid too late · sold out · ticket price refunded (D-"]
  hp1["hp1 · Help centre (from a5, fm4, sp2)"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  em6["em6 · Buyer email · late payment, ticket price refunded (D"]
  wa19["wa19 · WhatsApp · late payment, ticket price refunded (D-11"]
  em7["em7 · Buyer email · charged twice, second charge refunded "]
  s04x["s04x · Checkout · organiser at their sales limit, not charg"]
  s03 -->|"Continue"| s04
  s04 -->|"Pay by card"| s04b
  s04 -->|"Pay with MoMo"| s05
  s05 -->|"approved"| s06
  s05 -->|"not approved"| s05b
  s05b -->|"Try again"| s05
  s05b -->|"Pay by card instead"| s04b
  s04b -->|"paid"| s06
  s04 -->|"connection lost"| nw2
  s05 -->|"connection lost"| nw2
  nw2 -->|"Try again"| s04
  nw2 -->|"Check payment status"| s05
  s06 -->|"guest buyer"| a12
  s06 -->|"Open my ticket"| s07
  s06 -->|"Add to Apple Wallet (iPhone)"| w1
  s06 -->|"first ticket on iPhone"| pw1
  s06 -->|"email sent"| s08
  a12 -->|"Continue as email (code)"| a2
  a12 -->|"Continue with Google"| a1
  a12 -->|"Not now"| s07
  em2 -->|"Pay"| wo1
  wo3 -->|"Pay now"| wo1
  wo1 -->|"Pay now"| s04
  wo1 -->|"1 hour passes"| wo2
  wo2 -->|"Back to event / Leave waitlist"| b1
  b6 -->|"spot opens"| em2
  b6 -->|"spot opens"| wo3
  s05 -->|"Pay another way"| s04
  b6 -->|"Leave waitlist (toast with Undo) / Back to event"| b1
  s04 -->|"Have a coupon? Add"| s04c
  s04c -->|"Use coupon"| s04
  s04c -->|"code not accepted"| s04d
  s04d -->|"Pay without a coupon"| s04
  s04 -->|"2 minutes left on the hold"| tw1
  tw1 -->|"Add 5 minutes / Keep going"| s04
  tw1 -->|"hold ended"| tw2
  tw2 -->|"Start again"| s03
  tw2 -->|"Back to event"| b1
  s05 -->|"approved (Android)"| s06a
  s04b -->|"paid (Android)"| s06a
  s06a -->|"guest buyer"| a12
  s06a -->|"Open my ticket"| s07a
  s06a -->|"Add to Google Wallet"| w1a
  s06a -->|"first ticket on Android"| pw1a
  s06a -->|"email sent"| s08
  a12 -->|"Not now (Android)"| s07a
  s04 -->|"back"| s03
  s04 -->|"close (tickets stay held until the timer ends)"| b1h
  s04d -->|"Try another code"| s04c
  s03m -->|"Continue"| s04
  s03m -->|"back"| b1
  s05 -->|"Resend prompt / Pay another way while the first prompt is still open"| s05g
  s05g -->|"OK, keep waiting / close"| s05
  s05g -->|"Check payment status (approved)"| s06
  s05g -->|"Check payment status (not approved)"| s05b
  s05 -->|"prompt ended, no answer from MTN yet"| s05c
  s05b -->|"Check payment status (MTN not sure yet)"| s05c
  s05b -->|"Check payment status (approved after all)"| s06
  s05c -->|"Check payment status (approved) / MTN confirms"| s06
  s05c -->|"Check payment status (not approved)"| s05b
  s05c -->|"approved after the hold ended, tickets left"| s06L
  s05c -->|"approved after the hold ended, sold out"| s06R
  s05c -->|"Back to event (tickets stay held)"| b1h
  s05c -->|"Need help? Help centre"| hp1
  tw2 -->|"late MoMo approval, tickets left"| s06L
  tw2 -->|"late MoMo approval, sold out"| s06R
  s06L -->|"Open my ticket"| s07
  s06L -->|"Add to Apple Wallet"| w1
  s06R -->|"Join the waitlist"| b6
  s06R -->|"Find other events"| d1
  s06R -->|"Need help? Help centre"| hp1
  s06R -->|"system: refund email sent"| em6
  s06R -->|"system: refund WhatsApp sent"| wa19
  em6 -->|"Join the waitlist"| b6
  wa19 -->|"Join the waitlist"| b6
  wa19 -->|"Find other events"| d1
  em7 -->|"Open my ticket"| s07
  s04 -->|"Pay (organiser at their sales limit)"| s04x
  s04x -->|"Join the waitlist"| b6
  s04x -->|"Back to event"| b1
```

## 4. Tickets, transfer and Wallet

```mermaid
flowchart LR
  a6["a6 · My tickets · Upcoming"]
  sk3["sk3 · Loading skeleton · My tickets"]
  es1["es1 · Empty · My tickets (none yet)"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  fm1["fm1 · Find my tickets · enter email or phone"]
  s07["s07 · Live ticket · rotating QR · iPhone (Android: s07a)"]
  mt1["mt1 · Multi-ticket · one QR per person (2 × GA), swipe"]
  mt2["mt2 · Multi-ticket · Crew of 4, send each friend their own"]
  b7["b7 · Cancel registration · free event, confirm"]
  a7["a7 · My tickets · Past, with receipts"]
  t1["t1 · Transfer · enter friend's email or phone (from s07 T"]
  t2["t2 · Transfer · confirm"]
  t3["t3 · Transfer · sent"]
  t5["t5 · My tickets · sender after transfer (transferred stat"]
  t4["t4 · Recipient · claim a transferred ticket (link from em"]
  w1["w1 · Add to Apple Wallet · iPhone · backup pass explainer"]
  w2["w2 · Apple Wallet pass · fixed single-use backup QR (mock"]
  b2["b2 · Add to calendar · from event page or ticket"]
  s08["s08 · Ticket email · mobile mail app"]
  fm2["fm2 · Find my tickets · enter code"]
  fm3["fm3 · Find my tickets · tickets found"]
  fm4["fm4 · Find my tickets · same answer whether or not tickets"]
  a1["a1 · Sign-in sheet · one sheet for buyers and organisers"]
  em3["em3 · Buyer email · day-of reminder"]
  lg3["lg3 · Legal · Refund policy (ticket price only)"]
  pw1["pw1 · Add to Home Screen tip · iPhone Safari (after first "]
  s06["s06 · Payment confirmed · iPhone (Android: s06a)"]
  t4b["t4b · Recipient · enter the email code to claim (from t4)"]
  gw1["gw1 · Google Wallet pass · fixed single-use backup QR (fro"]
  s12["s12 · Scanner · pure black"]
  rc1["rc1 · Receipt detail (from a7)"]
  hp1["hp1 · Help centre (from a5, fm4, sp2)"]
  cx2["cx2 · Find my tickets · code expired (fm2)"]
  cx3["cx3 · Claim code already used or expired (t4b)"]
  tk1["tk1 · Ticket · sending closed (s07)"]
  tk2["tk2 · Ticket · sent to someone else (s07)"]
  tk3["tk3 · Ticket · refunded or event cancelled (s07)"]
  tk4["tk4 · Ticket · event ended (s07)"]
  fb1["fb1 · Send feedback (from a9)"]
  tk5["tk5 · My tickets · mixed states (mt1)"]
  tk6["tk6 · Ticket · open once with signal (offline, never opene"]
  b3["b3 · Share an event · WhatsApp first"]
  s07a["s07a · Live ticket · Android (Add to Google Wallet → gw1) ("]
  w1a["w1a · Add to Google Wallet · backup pass explainer, Androi"]
  pw1a["pw1a · Add to Home Screen tip · Android Chrome (after first"]
  s06a["s06a · Payment confirmed · Android (Add to Google Wallet → "]
  s03m["s03m · Choose tickets · festival over 3 days: weekend pass "]
  s07m["s07m · Live ticket · weekend pass, no Wallet backup (D-113)"]
  t6["t6 · Transfer cancelled · ticket back with you (D-114)"]
  t7["t7 · Ticket · transfer not claimed by the cut-off, back w"]
  tk7["tk7 · Ticket · event cancelled, refund in progress (refund"]
  a6 -->|"slow load"| sk3
  sk3 -->|"loaded"| a6
  a6 -->|"no tickets"| es1
  es1 -->|"Find events"| d1
  es1 -->|"Find my tickets"| fm1
  a6 -->|"Open ticket"| s07
  a6 -->|"order with 2+ tickets"| mt1
  a6 -->|"Crew of 4 order"| mt2
  a6 -->|"free ticket: cancel"| b7
  a6 -->|"Missing a ticket?"| fm1
  a6 -->|"Past tab"| a7
  mt1 -->|"Send ticket 2 to a friend"| t1
  mt2 -->|"Send"| t1
  s07 -->|"Transfer"| t1
  t1 -->|"Continue"| t2
  t2 -->|"Transfer ticket"| t3
  t2 -->|"Cancel"| t1
  t3 -->|"Back to my tickets"| t5
  t3 -->|"friend gets email"| t4
  s07 -->|"Add to Apple Wallet (iPhone)"| w1
  w1 -->|"Add to Apple Wallet"| w2
  s07 -->|"calendar"| b2
  s08 -->|"Open my live ticket"| s07
  s08 -->|"Apple Wallet"| w2
  fm1 -->|"Send code"| fm2
  fm2 -->|"code OK / Verify (code OK)"| fm3
  fm2 -->|"sent (same answer whether or not tickets exist, S31)"| fm4
  fm4 -->|"Try another"| fm1
  fm3 -->|"Open ticket"| s07
  fm3 -->|"Save to an account"| a1
  em3 -->|"Open my live ticket"| s07
  a7 -->|"refund line"| lg3
  b7 -->|"Confirm cancel / Keep my ticket"| a6
  t5 -->|"same screen, updated"| a6
  pw1 -->|"Not now / done"| s06
  t4 -->|"Claim ticket"| t4b
  t4b -->|"code OK"| s07
  s08 -->|"Google Wallet"| gw1
  gw1 -->|"backup QR scanned (single use)"| s12
  a7 -->|"Receipt"| rc1
  rc1 -->|"back"| a7
  fm4 -->|"Contact support"| hp1
  fm2 -->|"Use a different email"| fm1
  fm2 -->|"code expired"| cx2
  cx2 -->|"Send a new code"| fm2
  cx2 -->|"Use a different email"| fm1
  t4b -->|"claim link used or expired"| cx3
  cx3 -->|"Open my tickets"| mt1
  cx3 -->|"Find events"| d1
  s07 -->|"sending closed (2 h before doors)"| tk1
  tk1 -->|"Show my QR"| s07
  t3 -->|"sender later opens the sent ticket"| tk2
  tk2 -->|"Find events"| d1
  s07 -->|"refunded or event cancelled"| tk3
  tk3 -->|"See receipt"| rc1
  tk3 -->|"Find events"| d1
  s07 -->|"event ended"| tk4
  tk4 -->|"Rate this event (feedback form)"| fb1
  tk4 -->|"Find events"| d1
  mt1 -->|"some tickets sent or refunded"| tk5
  tk5 -->|"ticket card"| s07
  tk5 -->|"sent ticket card"| tk2
  tk5 -->|"refunded ticket card"| tk3
  s07 -->|"never opened, no signal"| tk6
  tk6 -->|"Try again / Show backup code"| s07
  b7 -->|"Add to calendar"| b2
  b7 -->|"Share"| b3
  s07 -->|"back (guest, opened from Find my tickets)"| fm1
  s07 -->|"back (signed in)"| a6
  cx2 -->|"Need help? Help centre"| hp1
  tk1 -->|"Need help? Help centre"| hp1
  tk2 -->|"Need help? Help centre"| hp1
  tk3 -->|"Need help? Help centre"| hp1
  tk4 -->|"Need help? Help centre"| hp1
  tk6 -->|"Need help? Help centre"| hp1
  a6 -->|"Open ticket (Android)"| s07a
  s08 -->|"Open my live ticket (Android)"| s07a
  fm3 -->|"Open ticket (Android)"| s07a
  em3 -->|"Open my live ticket (Android)"| s07a
  t4b -->|"code OK (Android)"| s07a
  tk1 -->|"Show my QR (Android)"| s07a
  tk5 -->|"ticket card (Android)"| s07a
  tk6 -->|"Try again / Show backup code (Android)"| s07a
  s07a -->|"Transfer"| t1
  s07a -->|"Add to Google Wallet"| w1a
  s07a -->|"calendar"| b2
  s07a -->|"sending closed (2 h before doors)"| tk1
  s07a -->|"refunded or event cancelled"| tk3
  s07a -->|"event ended"| tk4
  s07a -->|"never opened, no signal"| tk6
  s07a -->|"back (guest, opened from Find my tickets)"| fm1
  s07a -->|"back (signed in)"| a6
  w1a -->|"Add to Google Wallet"| gw1
  w1a -->|"close"| s07a
  pw1a -->|"Install / Not now / close"| s06a
  s03m -->|"paid (weekend pass)"| s07m
  s07m -->|"Transfer"| t1
  s07m -->|"close"| a6
  t3 -->|"Cancel transfer"| t6
  t3 -->|"not claimed by the cut-off (1 hour before)"| t7
  t6 -->|"Open my ticket"| s07
  t6 -->|"close"| a6
  t7 -->|"Show my QR"| s07
  t7 -->|"back"| a6
  t7 -->|"Need help? Help centre"| hp1
  s07 -->|"event cancelled, part of the refund waits for a My Ticket check"| tk7
  s07a -->|"event cancelled, part of the refund waits for a My Ticket check (Android)"| tk7
  tk7 -->|"See receipt"| rc1
  tk7 -->|"Find events"| d1
  tk7 -->|"Need help? Help centre"| hp1
  tk7 -->|"refund sent (system)"| tk3
```

## 5. Sign-in and account

```mermaid
flowchart LR
  a1["a1 · Sign-in sheet · one sheet for buyers and organisers"]
  a2["a2 · Email code · 6 digits, no password needed"]
  a2b["a2b · More options · password or passkey"]
  lg1["lg1 · Legal · Terms of use"]
  lg2["lg2 · Legal · Privacy (Ghana Data Protection Act, 2012)"]
  em4["em4 · Buyer email · sign-in code"]
  a3["a3 · Profile step · new account, phone number required"]
  a3e["a3e · Profile step · error, phone missing"]
  a5["a5 · Account menu · signed in"]
  a4["a4 · Passkey offer · after first sign-in"]
  a6["a6 · My tickets · Upcoming"]
  a8["a8 · Saved events"]
  a7["a7 · My tickets · Past, with receipts"]
  me1["me1 · My events · drafts, live, ended (from account menu '"]
  s16["s16 · Signed in · free events now, paid needs Get paid"]
  a9["a9 · Settings · profile, sign-in methods, reminders"]
  a10["a10 · Log out · confirmation"]
  es2["es2 · Empty · Saved (none)"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  b1["b1 · Event page · calendar, share, save"]
  da1["da1 · Delete account · confirmation (from a9)"]
  a11["a11 · Signed out · back to Discover"]
  lg3["lg3 · Legal · Refund policy (ticket price only)"]
  hp1["hp1 · Help centre (from a5, fm4, sp2)"]
  bo1["bo1 · Blocked organisers (from a9)"]
  fb1["fb1 · Send feedback (from a9)"]
  cx1["cx1 · Sign-in code wrong (a2)"]
  nm1["nm1 · Account · edit name"]
  pwd1["pwd1 · Account · set a password"]
  ph1["ph1 · Change phone · new number (from a9)"]
  ph2["ph2 · Change phone · WhatsApp code to the new number"]
  ph3["ph3 · Change phone · email code (second check)"]
  ph4["ph4 · Change phone · done (back on a9 with a toast)"]
  ap1["ap1 · Appearance picker · System / Light / Dark (from a9)"]
  a2w["a2w · Sign in with a WhatsApp code (from a1 · Use WhatsApp"]
  a2l["a2l · Sign-in link opened in another browser (from the a2 "]
  sx1["sx1 · Confirm it's you · 6-digit code, WhatsApp or passkey"]
  sx1e["sx1e · Confirm it's you · email change (sx1 dialog over a9,"]
  ec1["ec1 · Change email · new address (after Confirm it's you)"]
  sx2["sx2 · Confirm it's you · wrong or expired code"]
  ec2["ec2 · Change email · 6-digit code sent to the new email"]
  ec1e["ec1e · Change email · already used by another account"]
  ec3["ec3 · Change email · done (back on a9 with a toast)"]
  ec2e["ec2e · Change email · wrong or expired code (Send a new cod"]
  ecm["ecm · Email to the OLD address · your email was changed (N"]
  ec4["ec4 · Secure account · opened from the email to the old ad"]
  s03["s03 · Choose tickets · sheet step 1 (squad tier)"]
  ph2e["ph2e · Change phone · wrong WhatsApp code (t127u F-06)"]
  ph3e["ph3e · Change phone · wrong email code (t127u F-06)"]
  a3v["a3v · Create account · check the phone number by WhatsApp "]
  sx1p["sx1p · Confirm it's you · before adding a passkey or passwo"]
  em8["em8 · Security email · new passkey added (D-112)"]
  a9r["a9r · Settings · remove a way to sign in (confirm it's you"]
  a3ve["a3ve · Create account · wrong WhatsApp code (from a3v, D-11"]
  a1 -->|"Email me a code"| a2
  a1 -->|"More options"| a2b
  a1 -->|"Terms"| lg1
  a1 -->|"Privacy"| lg2
  a2 -->|"code email"| em4
  a2 -->|"new account"| a3
  a3 -->|"phone missing"| a3e
  a3e -->|"fix"| a3
  a2 -->|"returning user · only when sign-in started from the avatar menu"| a5
  a4 -->|"Done / Not now / Add a passkey (no code: signed in less than 10 minutes ago)"| a5
  a2b -->|"Sign in (password) / Use a passkey (only when the device can) · only when sign-in started from the avatar menu"| a5
  a5 -->|"My tickets"| a6
  a5 -->|"Saved events"| a8
  a5 -->|"Receipts"| a7
  a5 -->|"Sell tickets (has events)"| me1
  a5 -->|"Sell tickets (no events)"| s16
  a5 -->|"Settings"| a9
  a5 -->|"Log out"| a10
  a8 -->|"none saved"| es2
  es2 -->|"Find events"| d1
  a8 -->|"event"| b1
  a9 -->|"Delete account"| da1
  a9 -->|"Log out"| a10
  a10 -->|"Log out"| a11
  a11 -->|"Discover"| d1
  em4 -->|"type the code"| a2
  lg1 -->|"back arrow"| d1
  lg2 -->|"back arrow"| d1
  lg3 -->|"back arrow"| d1
  a5 -->|"Help and WhatsApp"| hp1
  a9 -->|"Blocked organisers"| bo1
  bo1 -->|"back / Unblock"| a9
  a9 -->|"Send feedback"| fb1
  fb1 -->|"Send"| a9
  a1 -->|"Continue with Google (new account)"| a3
  a1 -->|"Continue with Google (returning, or back to where they were) · only when sign-in started from the avatar menu"| a5
  a2 -->|"wrong code"| cx1
  cx1 -->|"Send a new code"| a2
  cx1 -->|"Use a different email"| a1
  a9 -->|"Name"| nm1
  nm1 -->|"Save"| a9
  pwd1 -->|"Save password"| a9
  a9 -->|"Phone"| ph1
  ph1 -->|"Send WhatsApp code"| ph2
  ph2 -->|"Continue (code OK)"| ph3
  ph3 -->|"Change number (email code OK)"| ph4
  ph4 -->|"toast closes, stays on Settings"| a9
  a9 -->|"Appearance"| ap1
  ap1 -->|"System / Light / Dark (saved, sheet closes)"| a9
  a2 -->|"Change email"| a1
  a2b -->|"Forgot password or don't have one? Use an email code"| a2
  nm1 -->|"Need help? Help centre"| hp1
  pwd1 -->|"Need help? Help centre"| hp1
  ph1 -->|"Need help? Help centre"| hp1
  ph2 -->|"Need help? Help centre"| hp1
  ph3 -->|"Need help? Help centre"| hp1
  cx1 -->|"Need help? Help centre"| hp1
  a1 -->|"Use WhatsApp instead"| a2w
  a2w -->|"new account"| a3
  a2w -->|"returning user · only when sign-in started from the avatar menu"| a5
  a2w -->|"wrong code"| cx1
  a2w -->|"Use email instead"| a2
  a2w -->|"Change number / back"| a1
  a2w -->|"Need help? Help centre"| hp1
  a2 -->|"Sign in button in the email, opened in another browser"| a2l
  a2l -->|"Sign in here · only when sign-in started from the avatar menu"| a5
  a2l -->|"Cancel, it wasn't me"| a1
  a2l -->|"Need help? Help centre"| hp1
  da1 -->|"Delete account (confirm it's you first)"| sx1
  sx1 -->|"Confirm (delete account)"| a11
  a9 -->|"Email (confirm it's you first)"| sx1e
  sx1e -->|"Confirm (email change)"| ec1
  sx1e -->|"wrong or expired code (same as sx2)"| sx2
  sx2 -->|"Confirm (right code, email change)"| ec1
  ec1 -->|"Send code"| ec2
  ec1 -->|"email already used by another account"| ec1e
  ec1 -->|"back"| a9
  ec1 -->|"Need help? Help centre"| hp1
  ec1e -->|"edit the email"| ec1
  ec1e -->|"Send code (with a different email)"| ec2
  ec1e -->|"back"| a9
  ec1e -->|"Need help? Help centre"| hp1
  ec2 -->|"Change email (right code, sends on the 6th digit)"| ec3
  ec2 -->|"wrong or expired code"| ec2e
  ec2 -->|"Change (email)"| ec1
  ec2 -->|"Need help? Help centre"| hp1
  ec2e -->|"Send a new code"| ec2
  ec2e -->|"Change email (right code)"| ec3
  ec2e -->|"Change (email)"| ec1
  ec2e -->|"Need help? Help centre"| hp1
  ec3 -->|"toast closes, stays on Settings"| a9
  ec3 -->|"system: notice sent to the old email"| ecm
  ecm -->|"Not you? Secure account"| ec4
  ec4 -->|"Sign in"| a1
  ec4 -->|"Need help? Help centre"| hp1
  a1 -->|"signed in · back to the event they were on"| b1
  a1 -->|"signed in · back to checkout (tickets still held)"| s03
  a1 -->|"signed in · back to Saved (Save needed sign-in)"| a8
  a2 -->|"signed in · back to the event they were on"| b1
  a2 -->|"signed in · back to checkout (tickets still held)"| s03
  a2 -->|"signed in · back to Saved (Save needed sign-in)"| a8
  a2b -->|"signed in · back to the event they were on"| b1
  a2b -->|"signed in · back to checkout (tickets still held)"| s03
  a2b -->|"signed in · back to Saved (Save needed sign-in)"| a8
  a2l -->|"signed in · back to the event they were on"| b1
  a2l -->|"signed in · back to checkout (tickets still held)"| s03
  a2l -->|"signed in · back to Saved (Save needed sign-in)"| a8
  a2w -->|"signed in · back to the event they were on"| b1
  a2w -->|"signed in · back to checkout (tickets still held)"| s03
  a2w -->|"signed in · back to Saved (Save needed sign-in)"| a8
  ph2 -->|"wrong code"| ph2e
  ph2e -->|"Try again (code OK)"| ph3
  ph2e -->|"Send a new code / back"| ph2
  ph2e -->|"Need help? Help centre"| hp1
  ph3 -->|"wrong code"| ph3e
  ph3e -->|"Try again (code OK)"| ph4
  ph3e -->|"Send a new code / back"| ph3
  ph3e -->|"Need help? Help centre"| hp1
  a10 -->|"Cancel"| a5
  a3 -->|"Create account (WhatsApp code sent)"| a3v
  a3e -->|"Create account (WhatsApp code sent)"| a3v
  a3v -->|"Verify and create account (right code)"| a4
  a3v -->|"Change number / back"| a3
  a3v -->|"Need help? Help centre"| hp1
  a9 -->|"Password · Set one / Add a passkey (confirm it's you first)"| sx1p
  sx1p -->|"Confirm (set a password)"| pwd1
  sx1p -->|"Confirm (passkey added) / back"| a9
  sx1p -->|"wrong or expired code (same as sx2)"| sx2
  sx1p -->|"system: security alert by email and WhatsApp"| em8
  sx1p -->|"Need help? Help centre"| hp1
  em8 -->|"Not you? Secure my account"| ec4
  a4 -->|"system: passkey added alert by email and WhatsApp"| em8
  a9 -->|"Google (Connected) · remove"| a9r
  a9r -->|"Remove Google (confirm it's you first)"| sx1p
  a9r -->|"Keep it / close"| a9
  a3v -->|"wrong code"| a3ve
  a3ve -->|"Try again (code OK)"| a4
  a3ve -->|"Change number / back"| a3
  a3ve -->|"Send a new code"| a3v
  a3ve -->|"Need help? Help centre"| hp1
```

## 6. Organiser: create, get paid, manage

```mermaid
flowchart LR
  s16["s16 · Signed in · free events now, paid needs Get paid"]
  c1["c1 · Create event · full length (start + end, rich descri"]
  s17["s17 · Get paid setup · saves a Paystack Transfer recipient"]
  s18["s18 · Get paid status · pending → verified"]
  gp1["gp1 · Get paid · needs a fix (name mismatch)"]
  s11["s11 · Free event setup · 100 free + top-up"]
  m0["m0 · Manage event · hub (organiser), full length"]
  me1["me1 · My events · drafts, live, ended (from account menu '"]
  me2["me2 · Payouts · history and statement"]
  s10["s10 · Event dashboard · held payouts"]
  es4["es4 · Empty · organiser event with no sales yet"]
  b3["b3 · Share an event · WhatsApp first"]
  sp2["sp2 · Sales paused · organiser limit reached (why + next)"]
  m8["m8 · Guest list · search, sort, check in, not going"]
  m10["m10 · Hosts and gate staff · roles, remove, unlock a scann"]
  s12["s12 · Scanner · pure black"]
  m1["m1 · Ticket types · sales periods (reorder later)"]
  m2["m2 · Ticket type · edit with its own sales period"]
  m3["m3 · Coupons · list"]
  m4["m4 · Create coupon · code, % or GH¢, limit, expiry"]
  m5["m5 · Coupon detail · redemptions + invalidate"]
  m9["m9 · Guest detail · manual check-in"]
  m11["m11 · Add a host · by email or phone, pick a role"]
  m15["m15 · Visibility and capacity"]
  m16["m16 · Getting in · location instructions"]
  m18["m18 · Ticket QR and Wallet · organiser event setting (from"]
  m13["m13 · Event actions · edit, move date, duplicate, cancel"]
  m14["m14 · Cancel event · how refunds work + strong confirm"]
  oe2["oe2 · Organiser email · event cancelled confirmation"]
  em1["em1 · Buyer email · event cancelled, refund (ticket price "]
  ev3["ev3 · Event state · cancelled (refund note) · related rows"]
  oe1["oe1 · Organiser email · daily sales summary"]
  rp1["rp1 · Refund progress · organiser (from oe2, oe3)"]
  lm1["lm1 · How limits work · organiser help (from s10)"]
  lr1["lr1 · Request a higher limit · organiser (from sp2)"]
  hp1["hp1 · Help centre (from a5, fm4, sp2)"]
  lr2["lr2 · Limit request sent · pending review"]
  md1["md1 · Move to a new date · organiser (from m13)"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  m0c["m0c · Manage event · cancelled state (after m14)"]
  a9["a9 · Settings · profile, sign-in methods, reminders"]
  sx1["sx1 · Confirm it's you · 6-digit code, WhatsApp or passkey"]
  po1["po1 · Change payout account · new MoMo number (from me2 · "]
  po2["po2 · Payout account changed · 24-hour hold + alert to old"]
  sx2["sx2 · Confirm it's you · wrong or expired code"]
  ct1["ct1 · Contact us page (footer)"]
  qp1["qp1 · Share kit · short link and QR poster (from m0 Share "]
  pl1["pl1 · Promoter links · sales per link (from m0) (t127u)"]
  pl2["pl2 · New promoter link · sheet (from pl1) (t127u)"]
  c1l["c1l · Create or edit event · Lineup and Good to know (from"]
  c1m["c1m · Create event · runs over several days, with day pass"]
  m0f["m0f · Manage event · free tickets running out (D-116)"]
  fp1["fp1 · Add free tickets · pick a pack (D-116)"]
  m8g["m8g · Guests · add a guest-list ticket (D-115)"]
  m4z["m4z · New coupon · 100% off makes a free ticket (D-115)"]
  m10r["m10r · Hosts and gate staff · what each role can do (D-117)"]
  s10f["s10f · Event dashboard · free event, free tickets running o"]
  rp1w["rp1w · Refund progress · organiser, part of the refund wait"]
  m8d["m8d · Guests · download the guest list (name, ticket type,"]
  tk7["tk7 · Ticket · event cancelled, refund in progress (refund"]
  oe4["oe4 · Organiser email · payout sent, amount and reference "]
  po3["po3 · Payouts · Transfer failed, fix your payout account ("]
  db1["db1 · Money owed · organiser debt notice after refunds (D-"]
  db3["db3 · Pay back money owed · MoMo prompt or payment link (D"]
  db2["db2 · Event dashboard · sales paused because money is owed"]
  oe5["oe5 · Organiser email · account freezes in 4 days if money"]
  s16 -->|"New free event"| c1
  s16 -->|"Set up Get paid"| s17
  s17 -->|"Submit"| s18
  s18 -->|"rejected"| gp1
  gp1 -->|"Send for checking"| s18
  s18 -->|"verified: create paid event"| c1
  c1 -->|"free event with 100+ guests"| s11
  s11 -->|"Pay / publish"| m0
  c1 -->|"Publish"| m0
  c1 -->|"Save draft"| me1
  me1 -->|"event row"| m0
  me1 -->|"+ new / Edit draft / add new event"| c1
  me1 -->|"Payouts"| me2
  m0 -->|"dashboard / See dashboard"| s10
  s10 -->|"0 sold"| es4
  es4 -->|"Share on WhatsApp"| b3
  s10 -->|"GH¢3,000 cap reached"| sp2
  s10 -->|"Guest list"| m8
  s10 -->|"Gate staff"| m10
  m0 -->|"Share"| b3
  m0 -->|"Edit"| c1
  m0 -->|"Scan"| s12
  m0 -->|"Tickets"| m1
  m1 -->|"ticket type"| m2
  m0 -->|"Coupons"| m3
  m3 -->|"Create / add coupon"| m4
  m3 -->|"coupon"| m5
  m0 -->|"Guests"| m8
  m8 -->|"guest / ⋯ More"| m9
  m0 -->|"Hosts and gate staff"| m10
  m10 -->|"Add a person"| m11
  m0 -->|"Visibility"| m15
  m0 -->|"Getting in"| m16
  m0 -->|"Ticket QR and Wallet"| m18
  m0 -->|"··· actions"| m13
  m13 -->|"Edit / Duplicate"| c1
  m13 -->|"Cancel event"| m14
  m14 -->|"confirmation email"| oe2
  m14 -->|"buyer refund emails"| em1
  em1 -->|"event page now cancelled"| ev3
  s10 -->|"daily summary email"| oe1
  oe1 -->|"Open dashboard"| s10
  m2 -->|"Save"| m1
  m4 -->|"Create"| m3
  m5 -->|"back / Invalidate"| m3
  m9 -->|"Check in"| m8
  m15 -->|"Save"| m0
  m16 -->|"Save"| m0
  m18 -->|"Save"| m0
  me2 -->|"back"| me1
  sp2 -->|"back"| s10
  oe2 -->|"See refund progress"| rp1
  rp1 -->|"back to dashboard"| s10
  s10 -->|"See all payouts"| me2
  s10 -->|"How limits work"| lm1
  lm1 -->|"Request higher limit"| lr1
  sp2 -->|"Request higher limit"| lr1
  sp2 -->|"Contact support"| hp1
  lr1 -->|"Send request"| lr2
  lr2 -->|"Back to dashboard"| s10
  md1 -->|"Move date and tell buyers"| m0
  m1 -->|"back to Manage event / Done"| m0
  m3 -->|"back to Manage event"| m0
  m8 -->|"back to Manage event"| m0
  m10 -->|"back to Manage event"| m0
  em1 -->|"Find other events"| d1
  m0c -->|"Refund progress"| rp1
  m0c -->|"Duplicate as a new event"| c1
  m0c -->|"back to dashboard"| s10
  s10 -->|"share event"| b3
  s10 -->|"back to Manage event"| m0
  m8 -->|"scan"| s12
  oe1 -->|"Email settings (Daily sales email toggle)"| a9
  gp1 -->|"Upload Ghana Card again"| s17
  m14 -->|"Cancel event (confirm it's you first)"| sx1
  sx1 -->|"Confirm (cancel event, event now shows as cancelled)"| m0c
  m11 -->|"Send invite (confirm it's you first)"| sx1
  m11 -->|"back"| m10
  sx1 -->|"Confirm (co-host or gate staff added)"| m10
  me2 -->|"Change (payout account)"| po1
  po1 -->|"Continue"| sx1
  po1 -->|"back"| me2
  po1 -->|"Need help? Help centre"| hp1
  sx1 -->|"Confirm (payout change)"| po2
  sx1 -->|"wrong or expired code"| sx2
  sx2 -->|"Send a new code"| sx1
  sx2 -->|"Confirm (right code)"| po2
  po2 -->|"Back to Payouts"| me2
  po2 -->|"Not you? Freeze payouts (contact support, payouts frozen)"| ct1
  po2 -->|"Need help? Help centre"| hp1
  m0 -->|"Share kit"| qp1
  es4 -->|"Get QR poster"| qp1
  qp1 -->|"back"| m0
  m0 -->|"Promoter links"| pl1
  pl1 -->|"New promoter link"| pl2
  pl2 -->|"Create link / close"| pl1
  pl1 -->|"back"| m0
  m0 -->|"Lineup and Good to know"| c1l
  c1l -->|"Save / back"| m0
  c1 -->|"Runs over several days?"| c1m
  c1m -->|"Save dates and passes / back"| c1
  m0 -->|"free event: free tickets running out"| m0f
  m0f -->|"Add a pack"| fp1
  m0f -->|"Guests"| m8
  m0f -->|"Hosts and gate staff"| m10
  m0f -->|"back"| me1
  fp1 -->|"Pay with MoMo (pack added, toast) / back"| m0f
  fp1 -->|"Need help? Help centre"| hp1
  m8 -->|"Add a guest-list ticket"| m8g
  m8g -->|"Add guest and send ticket / close"| m8
  m4 -->|"100% off"| m4z
  m4z -->|"Create coupon"| m3
  m4z -->|"back"| m4
  m10 -->|"See details"| m10r
  m10r -->|"back"| m10
  m0 -->|"See dashboard (free event, 90+ of the free 100 used)"| s10f
  s10f -->|"Add a pack"| fp1
  s10f -->|"Guest list"| m8
  s10f -->|"Gate staff"| m10
  s10f -->|"Share event"| b3
  s10f -->|"back to Manage event"| m0
  fp1 -->|"Pay with MoMo (opened from the dashboard) / back"| s10f
  m0c -->|"Refund progress (part waits for a My Ticket check)"| rp1w
  oe2 -->|"See refund progress (part waits for a My Ticket check)"| rp1w
  rp1w -->|"back"| m0c
  rp1w -->|"My Ticket approves the rest (system)"| rp1
  m8 -->|"Download list"| m8d
  m8d -->|"close (after the download)"| m8
  rp1w -->|"buyers see 'Refund in progress' (system)"| tk7
  me2 -->|"payout sent (system email + WhatsApp)"| oe4
  oe4 -->|"See payout details"| me2
  me2 -->|"Transfer failed (system)"| po3
  po3 -->|"Change payout account"| po1
  po3 -->|"Contact support"| ct1
  po3 -->|"Need help? Help centre"| hp1
  po3 -->|"back"| me2
  rp1w -->|"you owe the rest (system, after My Ticket refunds it)"| db1
  db1 -->|"Pay it back"| db3
  db1 -->|"See refunds"| rp1w
  db1 -->|"Need help? Help centre"| hp1
  db1 -->|"back"| s10
  s10 -->|"sales paused: money owed (system)"| db2
  db2 -->|"Pay it back"| db3
  db2 -->|"Why is this paused?"| db1
  db2 -->|"back"| s10
  db3 -->|"Pay (sales reopen once Paystack confirms)"| s10
  db3 -->|"Need help? Help centre"| hp1
  db3 -->|"back"| db1
  db1 -->|"freeze warning (system, 4 days before)"| oe5
  oe5 -->|"Pay it back"| db3
  oe5 -->|"Contact support"| ct1
```

## 7. Gate scanner

```mermaid
flowchart LR
  sc1["sc1 · Scanner · offline pack syncing"]
  s12["s12 · Scanner · pure black"]
  sc2["sc2 · Scanner · sync failed"]
  sc4["sc4 · Scanner · find guest by name"]
  s13a["s13a · Verdict · VALID"]
  s13b["s13b · Verdict · INVALID"]
  s13c["s13c · Verdict · ALREADY SCANNED (amber)"]
  sc3["sc3 · Scanner verdict · WRONG EVENT"]
  w2["w2 · Apple Wallet pass · fixed single-use backup QR (mock"]
  sc5["sc5 · Scanner · enter backup code (5 tries)"]
  sc6["sc6 · Scanner · backup code locked after 5 wrong tries"]
  sc7["sc7 · Organiser · unlock a locked scanner (from alert or m"]
  m10["m10 · Hosts and gate staff · roles, remove, unlock a scann"]
  sc8["sc8 · Scanner · unlocked by the organiser"]
  m0["m0 · Manage event · hub (organiser), full length"]
  m11["m11 · Add a host · by email or phone, pick a role"]
  sc0["sc0 · Gate staff · personal link plus one-time code (D-120"]
  sc1 -->|"pack ready"| s12
  sc1 -->|"download failed"| sc2
  sc2 -->|"Try again"| sc1
  sc2 -->|"Find guest by name"| sc4
  s12 -->|"valid"| s13a
  s12 -->|"invalid"| s13b
  s12 -->|"already scanned"| s13c
  s12 -->|"wrong event"| sc3
  s12 -->|"Find by name or phone"| sc4
  s13a -->|"Next scan"| s12
  s13b -->|"Next scan"| s12
  s13c -->|"Next scan"| s12
  sc3 -->|"Next scan"| s12
  sc4 -->|"Admit"| s12
  w2 -->|"backup QR scanned (single use)"| s12
  s12 -->|"Enter backup code"| sc5
  sc5 -->|"code OK"| s13a
  sc5 -->|"code already used"| s13c
  sc5 -->|"5 wrong tries"| sc6
  sc6 -->|"Find guest by name instead"| sc4
  sc6 -->|"Back to scanning QR codes"| s12
  sc6 -->|"organiser alerted"| sc7
  m10 -->|"Unlock a locked scanner"| sc7
  sc7 -->|"Unlock now"| sc8
  sc7 -->|"Wait (unlocks itself after 5 min)"| m10
  sc8 -->|"Back to scanning QR codes"| s12
  sc8 -->|"enter code again (5 new tries)"| sc5
  s12 -->|"close (organiser)"| m0
  s12 -->|"close (gate staff)"| sc1
  m10 -->|"Done"| m0
  m11 -->|"gate staff opens their personal link"| sc0
  sc0 -->|"Open scanner (right code, gate pack downloads)"| sc1
```

## 8. Date change: keep or refund

```mermaid
flowchart LR
  m13["m13 · Event actions · edit, move date, duplicate, cancel"]
  md1["md1 · Move to a new date · organiser (from m13)"]
  em5["em5 · Buyer email · date changed, keep or refund"]
  oe3["oe3 · Organiser email · date moved, refund window"]
  pp1["pp1 · Date changed · buyer chooses keep or refund"]
  pp3["pp3 · Date changed · ticket kept"]
  pp2["pp2 · Date changed · refund requested"]
  s07["s07 · Live ticket · rotating QR · iPhone (Android: s07a)"]
  b2["b2 · Add to calendar · from event page or ticket"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  rc1["rc1 · Receipt detail (from a7)"]
  rp1["rp1 · Refund progress · organiser (from oe2, oe3)"]
  md2["md2 · Move to a new date · no changes left (from m13)"]
  m14["m14 · Cancel event · how refunds work + strong confirm"]
  hp1["hp1 · Help centre (from a5, fm4, sp2)"]
  s07a["s07a · Live ticket · Android (Add to Google Wallet → gw1) ("]
  ev4["ev4 · Event state · postponed (new date)"]
  pp0["pp0 · Keep or refund · from the public page, prove it's yo"]
  a1["a1 · Sign-in sheet · one sheet for buyers and organisers"]
  fm1["fm1 · Find my tickets · enter email or phone"]
  m13 -->|"Move to a new date"| md1
  md1 -->|"buyers told by email + WhatsApp"| em5
  md1 -->|"organiser confirmation"| oe3
  em5 -->|"Keep my ticket / Get ticket price back"| pp1
  pp1 -->|"keep (default if no answer)"| pp3
  pp1 -->|"refund, within 14 days"| pp2
  pp3 -->|"Open my ticket"| s07
  pp3 -->|"Add new date to calendar"| b2
  pp2 -->|"Find other events"| d1
  pp2 -->|"See receipt"| rc1
  oe3 -->|"See refund progress"| rp1
  m13 -->|"Move to a new date (no changes left)"| md2
  md2 -->|"Cancel event"| m14
  md2 -->|"Back to Manage event / back arrow"| m13
  md2 -->|"Need help? Help centre"| hp1
  pp3 -->|"Open my ticket (Android)"| s07a
  ev4 -->|"Keep or refund"| pp0
  pp0 -->|"Sign in (then back to keep or refund)"| a1
  pp0 -->|"Find my tickets (then keep or refund from the ticket)"| fm1
  pp0 -->|"back"| ev4
  pp0 -->|"Need help? Help centre"| hp1
```

## 9. Help and public pages

```mermaid
flowchart LR
  d1["d1 · Discover · full page, header to footer (signed out)"]
  pr1["pr1 · Pricing page (from d1 'See pricing')"]
  fq1["fq1 · FAQs page (footer)"]
  ct1["ct1 · Contact us page (footer)"]
  ck1["ck1 · Legal · Cookies (footer)"]
  gs1["gs1 · Gate scanner page (footer)"]
  c1["c1 · Create event · full length (start + end, rich descri"]
  hp1["hp1 · Help centre (from a5, fm4, sp2)"]
  a5["a5 · Account menu · signed in"]
  rp2["rp2 · Report an event · form from the footer (t127u F-08)"]
  da1["da1 · Delete account · confirmation (from a9)"]
  fm4["fm4 · Find my tickets · same answer whether or not tickets"]
  sp2["sp2 · Sales paused · organiser limit reached (why + next)"]
  ct2["ct2 · Contact us · message sent (t127u F-15)"]
  d1 -->|"See pricing / footer Pricing"| pr1
  d1 -->|"footer FAQs"| fq1
  d1 -->|"footer Contact us"| ct1
  d1 -->|"footer Cookies"| ck1
  d1 -->|"footer Gate scanner"| gs1
  pr1 -->|"Sell tickets"| c1
  gs1 -->|"Sell tickets"| c1
  fq1 -->|"back"| d1
  ck1 -->|"back arrow"| d1
  hp1 -->|"help topic"| fq1
  hp1 -->|"Email help"| ct1
  hp1 -->|"back (to the page that opened Help)"| a5
  d1 -->|"footer Report an event"| rp2
  rp2 -->|"Send report (toast: Report sent) / back"| d1
  d1 -->|"footer Delete my data (sign in first if needed)"| da1
  hp1 -->|"back (opened from fm4)"| fm4
  hp1 -->|"back (opened from sp2)"| sp2
  ct1 -->|"Send message"| ct2
  ct2 -->|"Back to events"| d1
  ct2 -->|"Help centre"| hp1
```

## 10. Admin (internal, owner only for now)

```mermaid
flowchart LR
  ad2["ad2 · Admin · dashboard (queues and health)"]
  ad3["ad3 · Admin · organiser verification queue"]
  ad5["ad5 · Admin · events moderation (reports)"]
  ad6["ad6 · Admin · payouts and holds"]
  ad7["ad7 · Admin · refunds and disputes"]
  ad8["ad8 · Admin · sales-limit requests"]
  ad9["ad9 · Admin · featured slots calendar (live at launch)"]
  ad10["ad10 · Admin · users and blocks"]
  ad11["ad11 · Admin · audit log"]
  ad4["ad4 · Admin · organiser review detail"]
  ad12["ad12 · Admin · staff and roles (owner only for now)"]
  s17["s17 · Get paid setup · saves a Paystack Transfer recipient"]
  b9["b9 · Report sent · thanks + block option"]
  lr1["lr1 · Request a higher limit · organiser (from sp2)"]
  lr2["lr2 · Limit request sent · pending review"]
  gp1["gp1 · Get paid · needs a fix (name mismatch)"]
  ad1["ad1 · Admin · owner sign-in (only account allowed)"]
  ad1b["ad1b · Admin · second step: passkey or security key (after "]
  ad1c["ad1c · Admin · backup: authenticator app code or recovery c"]
  ad14["ad14 · Admin · Automatic rules (D-124 to D-133, payout rele"]
  ad5f["ad5f · Admin · new events flagged by the automatic check (D"]
  ad7w["ad7w · Admin · refund safety stop, the rest waits for the o"]
  ad15["ad15 · Admin · money owed by organisers (debts list, D-147,"]
  ad2 -->|"Organisers to verify"| ad3
  ad2 -->|"Reported events"| ad5
  ad2 -->|"Payouts held"| ad6
  ad2 -->|"Refunds and disputes"| ad7
  ad2 -->|"Limit requests"| ad8
  ad2 -->|"Featured slots calendar"| ad9
  ad2 -->|"Users"| ad10
  ad2 -->|"Audit log"| ad11
  ad3 -->|"organiser row"| ad4
  ad4 -->|"Approve / Needs fix / back arrow"| ad3
  ad5 -->|"back arrow · or queue empty after Dismiss, Pause or Freeze"| ad2
  ad6 -->|"back arrow · or queue empty after Release hold"| ad2
  ad7 -->|"back arrow"| ad2
  ad8 -->|"back arrow · or queue empty after Approve or Decline"| ad2
  ad9 -->|"back arrow"| ad2
  ad10 -->|"back arrow"| ad2
  ad11 -->|"back arrow"| ad2
  ad2 -->|"Staff and roles"| ad12
  ad12 -->|"back arrow"| ad2
  s17 -->|"Get paid submitted (staff queue)"| ad3
  b9 -->|"report lands in queue"| ad5
  lr1 -->|"request lands in queue"| ad8
  ad8 -->|"decision sent to organiser"| lr2
  ad4 -->|"Needs fix sent to organiser"| gp1
  ad3 -->|"back arrow"| ad2
  ad1 -->|"Sign in with Google"| ad1b
  ad1b -->|"Use passkey or security key"| ad2
  ad1b -->|"Use authenticator app instead / Use a recovery code"| ad1c
  ad1c -->|"Confirm"| ad2
  ad1c -->|"Back to passkey"| ad1b
  ad2 -->|"Automatic rules"| ad14
  ad14 -->|"back arrow"| ad2
  ad5 -->|"New events flagged"| ad5f
  ad5f -->|"Reports"| ad5
  ad5f -->|"back arrow · or queue empty after Dismiss or Freeze"| ad2
  ad7 -->|"Waiting for you / Refund safety stop row"| ad7w
  ad7w -->|"Refund the rest / Keep waiting / back arrow · or Open tab"| ad7
  ad7w -->|"back arrow"| ad2
  ad2 -->|"Money owed"| ad15
  ad15 -->|"back arrow"| ad2
  ad15 -->|"case detail (refunds after reports)"| ad7w
```

## 11. WhatsApp buying

```mermaid
flowchart LR
  b1["b1 · Event page · calendar, share, save"]
  wa1["wa1 · WhatsApp · opened from the event page (code SUNSET19"]
  m0["m0 · Manage event · hub (organiser), full length"]
  wm1["wm1 · Organiser · WhatsApp sales (per event, on by default"]
  wa2["wa2 · WhatsApp · buyer messages without a code (pick an ev"]
  wa17["wa17 · WhatsApp · event not found, or sold on the website o"]
  wa3["wa3 · WhatsApp · pick a date (only when the event has more"]
  wa4["wa4 · WhatsApp · pick a ticket type (all-in prices)"]
  wa16["wa16 · WhatsApp · HELP, support number, STOP / START"]
  wa5["wa5 · WhatsApp · pick quantity 1–10"]
  wa14["wa14 · WhatsApp · sold out → waitlist; sales paused"]
  wa6["wa6 · WhatsApp · order review, all-in price, 10-minute hol"]
  wa8["wa8 · WhatsApp · confirm MoMo number and network"]
  wa7["wa7 · WhatsApp · coupon and email for a copy"]
  wa9["wa9 · WhatsApp · MoMo prompt sent (Paystack charge, 3 minu"]
  wa10["wa10 · WhatsApp · paid → tickets delivered (only after veri"]
  wa11["wa11 · WhatsApp · prompt timed out, or declined"]
  wa12["wa12 · WhatsApp · not enough money, then hold expired"]
  s04["s04 · Checkout · sheet step 2 (MoMo first, guest)"]
  s07["s07 · Live ticket · rotating QR · iPhone (Android: s07a)"]
  s08["s08 · Ticket email · mobile mail app"]
  fm1["fm1 · Find my tickets · enter email or phone"]
  wa13["wa13 · WhatsApp · free event: Confirm instead of Pay"]
  wo3["wo3 · WhatsApp · waitlist offer message"]
  wa15["wa15 · WhatsApp · TICKETS: resend my tickets"]
  hp1["hp1 · Help centre (from a5, fm4, sp2)"]
  wa7b["wa7b · WhatsApp · coupon not accepted (invalid, expired, us"]
  wa18["wa18 · WhatsApp · hold ending soon (2 minutes left)"]
  s07a["s07a · Live ticket · Android (Add to Google Wallet → gw1) ("]
  b1h["b1h · Event page · back from checkout, tickets still held "]
  wa20["wa20 · WhatsApp · name on ticket, paid and free (D-155)"]
  b1 -->|"Get tickets on WhatsApp"| wa1
  m0 -->|"WhatsApp sales"| wm1
  wm1 -->|"Save"| m0
  wm1 -->|"buyer opens shared WhatsApp link"| wa1
  wa2 -->|"pick an event / type code"| wa1
  wa2 -->|"name not found"| wa17
  wa17 -->|"Did you mean / Accra Sunset Sessions"| wa1
  wa17 -->|"Buy on myticket.gh (WhatsApp sales off)"| b1
  wa1 -->|"Buy tickets (2+ dates)"| wa3
  wa1 -->|"Buy tickets"| wa4
  wa1 -->|"Event details"| b1
  wa1 -->|"Help"| wa16
  wa3 -->|"date picked / Fri 18 Dec · 9 PM / Sat 19 Dec · 9 PM"| wa4
  wa4 -->|"ticket picked"| wa5
  wa4 -->|"type sold out"| wa14
  wa6 -->|"Pay"| wa8
  wa6 -->|"Coupon or email"| wa7
  wa6 -->|"Cancel"| wa2
  wa7 -->|"Pay"| wa8
  wa8 -->|"number + network / MTN / Telecel / AT Money"| wa9
  wa9 -->|"approved, webhook verified + re-checked"| wa10
  wa9 -->|"no approval in 3 min / declined"| wa11
  wa9 -->|"not enough money"| wa12
  wa9 -->|"Pay by link instead"| s04
  wa11 -->|"Try again"| wa9
  wa11 -->|"hold expired"| wa12
  wa12 -->|"Try again"| wa9
  wa12 -->|"Another number"| wa8
  wa12 -->|"Start again"| wa1
  wa12 -->|"Find other events / Cancel order"| wa2
  wa10 -->|"Open my tickets"| s07
  wa10 -->|"email copy (if given)"| s08
  wa10 -->|"find later by phone number"| fm1
  wa13 -->|"Open my tickets"| s07
  wa14 -->|"spot opens (waitlist offer)"| wo3
  wa14 -->|"Other tickets"| wa4
  wa14 -->|"Find other events (sales paused)"| wa2
  wa15 -->|"Open my tickets"| s07
  wa16 -->|"TICKETS"| wa15
  wa16 -->|"Talk to a person (separate support number)"| hp1
  wa7 -->|"Cancel"| wa2
  wa11 -->|"Cancel order"| wa2
  wa11 -->|"Another number"| wa8
  wa12 -->|"Pay by link"| s04
  wa13 -->|"Cancel"| wa2
  wa17 -->|"See events"| wa2
  wa11 -->|"Pay by link (separate link message)"| s04
  wa7 -->|"coupon not accepted"| wa7b
  wa7b -->|"Pay without coupon / Pay GH¢ 543.60"| wa8
  wa7b -->|"Cancel"| wa2
  wa6 -->|"2 minutes left on the hold"| wa18
  wa18 -->|"Pay GH¢ 543.60"| wa8
  wa18 -->|"Cancel"| wa2
  wa18 -->|"hold ended"| wa12
  wa10 -->|"Open my tickets (Android)"| s07a
  wa13 -->|"Open my tickets (Android)"| s07a
  wa15 -->|"Open my tickets (Android)"| s07a
  b1h -->|"Get tickets on WhatsApp"| wa1
  wa5 -->|"quantity (paid ticket) / quantity (free event)"| wa20
  wa20 -->|"name sent (paid ticket)"| wa6
  wa20 -->|"name sent (free event)"| wa13
```

## 12. Featured (organisers buy slots)

```mermaid
flowchart LR
  m0["m0 · Manage event · hub (organiser), full length"]
  fe4["fe4 · My featured slots · active, scheduled, waiting, ende"]
  fe1["fe1 · Get featured · pick a placement (from m0)"]
  fe2["fe2 · Get featured · preview how it looks"]
  p1["p1 · Get featured · pick dates and pay (from fe2)"]
  fe3["fe3 · Get featured · receipt (Paystack verified), waiting "]
  ad13["ad13 · Admin · featured review (approve or refuse)"]
  ad2["ad2 · Admin · dashboard (queues and health)"]
  ad9["ad9 · Admin · featured slots calendar (live at launch)"]
  d1["d1 · Discover · full page, header to footer (signed out)"]
  b1["b1 · Event page · calendar, share, save"]
  m0 -->|"Featured"| fe4
  fe4 -->|"Get featured"| fe1
  fe1 -->|"See preview"| fe2
  fe2 -->|"Change placement"| fe1
  fe2 -->|"Pick dates"| p1
  p1 -->|"Pay GH¢ 713.92 with MoMo (price + Paystack 1.95%, verified)"| fe3
  fe3 -->|"My featured slots"| fe4
  fe3 -->|"slot lands in the review queue"| ad13
  ad13 -->|"Approve (owner) / Refuse and refund (Featured price back, Paystack fee not refunded, organiser told by WhatsApp + email)"| fe4
  ad13 -->|"back arrow"| ad2
  ad2 -->|"Featured to review"| ad13
  ad9 -->|"To review"| ad13
  fe4 -->|"back to Manage event"| m0
  d1 -->|"Featured event card"| b1
```

## Every screen: where it comes from and where it goes

| Screen | Name | Area | Comes from | Goes to |
|---|---|---|---|---|
| s00 | Cover (board only) | Board | board only (spec, wide or dark variant) | board only |
| ds | Design system (board only) | Board | board only (spec, wide or dark variant) | board only |
| o1 | First visit · pick your city (one step, skippable) · Continue goes to Discover (d1) | Buyer discovery | system: first visit | d1 (Skip / Continue to events) |
| o2 | First visit · interests · DEFERRED, no entry at launch | Buyer discovery | DEFERRED: entry removed (v11/v12) | DEFERRED |
| d1 | Discover · full page, header to footer (signed out) | Buyer discovery | o1 (Skip / Continue to events); sk1 (loaded); b12 (Show events); sr2 (try city / date chip); es3 (Browse Accra / next weekend); ev3 (Find other events / Browse events / Find other events / close); ev6 (Browse events); ev1 (Browse events / Find other events / close); ev2 (Browse events / Find other events / close); s06R (Find other events); wa19 (Find other events); es1 (Find events); cx3 (Find events); tk2 (Find events); tk3 (Find events); tk4 (Find events); tk7 (Find events); es2 (Find events); a11 (Discover); lg1 (back arrow); lg2 (back arrow); lg3 (back arrow); em1 (Find other events); pp2 (Find other events); fq1 (back); ck1 (back arrow); rp2 (Send report (toast: Report sent) / back); ct2 (Back to events) | sk1 (slow load); nw1 (no connection); b12 (filter button); sr1 (type search); es3 (city has no events); b11 (category chip / category chip (Concert, Church, Party, Conference)); b1 (event card); b10 (host name); c1 (Sell tickets); fm1 (footer: Find my tickets); lg1 (footer: Terms); lg2 (footer: Privacy); lg3 (footer: Refund policy); a1 (Sign in); pr1 (See pricing / footer Pricing); fq1 (footer FAQs); ct1 (footer Contact us); ck1 (footer Cookies); gs1 (footer Gate scanner); rp2 (footer Report an event); da1 (footer Delete my data (sign in first if needed)); b1 (Featured event card) |
| a1 | Sign-in sheet · one sheet for buyers and organisers | Account and auth | d1 (Sign in); a12 (Continue with Google); fm3 (Save to an account); cx1 (Use a different email); a2 (Change email); a2w (Change number / back); a2l (Cancel, it wasn't me); ec4 (Sign in); pp0 (Sign in (then back to keep or refund)) | a2 (Email me a code); a2b (More options); lg1 (Terms); lg2 (Privacy); a3 (Continue with Google (new account)); a5 (Continue with Google (returning, or back to where they were) · only when sign-in started from the avatar menu); a2w (Use WhatsApp instead); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a2 | Email code · 6 digits, no password needed | Account and auth | a12 (Continue as email (code)); a1 (Email me a code); em4 (type the code); cx1 (Send a new code); a2b (Forgot password or don't have one? Use an email code); a2w (Use email instead) | em4 (code email); a3 (new account); a5 (returning user · only when sign-in started from the avatar menu); cx1 (wrong code); a1 (Change email); a2l (Sign in button in the email, opened in another browser); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a2b | More options · password or passkey | Account and auth | a1 (More options) | a5 (Sign in (password) / Use a passkey (only when the device can) · only when sign-in started from the avatar menu); a2 (Forgot password or don't have one? Use an email code); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a3 | Profile step · new account, phone number required | Account and auth | a2 (new account); a3e (fix); a1 (Continue with Google (new account)); a2w (new account); a3v (Change number / back); a3ve (Change number / back) | a3e (phone missing); a3v (Create account (WhatsApp code sent)) |
| a3e | Profile step · error, phone missing | Account and auth | a3 (phone missing) | a3 (fix); a3v (Create account (WhatsApp code sent)) |
| a4 | Passkey offer · after first sign-in | Account and auth | a3v (Verify and create account (right code)); a3ve (Try again (code OK)) | a5 (Done / Not now / Add a passkey (no code: signed in less than 10 minutes ago)); em8 (system: passkey added alert by email and WhatsApp) |
| a5 | Account menu · signed in | Account and auth | a2 (returning user · only when sign-in started from the avatar menu); a4 (Done / Not now / Add a passkey (no code: signed in less than 10 minutes ago)); a2b (Sign in (password) / Use a passkey (only when the device can) · only when sign-in started from the avatar menu); a1 (Continue with Google (returning, or back to where they were) · only when sign-in started from the avatar menu); a2w (returning user · only when sign-in started from the avatar menu); a2l (Sign in here · only when sign-in started from the avatar menu); a10 (Cancel); hp1 (back (to the page that opened Help)) | a6 (My tickets); a8 (Saved events); a7 (Receipts); me1 (Sell tickets (has events)); s16 (Sell tickets (no events)); a9 (Settings); a10 (Log out); hp1 (Help and WhatsApp) |
| a6 | My tickets · Upcoming | Tickets | nw1 (My tickets / account icon (signed in) or sign-in sheet a1); es3 (account icon (signed in) or sign-in sheet a1); ev6 (account icon (signed in) or sign-in sheet a1); sk1 (account icon (signed in) or sign-in sheet a1); sk3 (loaded); b7 (Confirm cancel / Keep my ticket); t5 (same screen, updated); s07 (back (signed in)); s07a (back (signed in)); s07m (close); t6 (close); t7 (back); a5 (My tickets) | sk3 (slow load); es1 (no tickets); s07 (Open ticket); mt1 (order with 2+ tickets); mt2 (Crew of 4 order); b7 (free ticket: cancel); fm1 (Missing a ticket?); a7 (Past tab); s07a (Open ticket (Android)) |
| a7 | My tickets · Past, with receipts | Tickets | a6 (Past tab); rc1 (back); a5 (Receipts) | lg3 (refund line); rc1 (Receipt) |
| a8 | Saved events | Account and auth | b1 (Save toggles in place · toast "See saved" opens Saved); b1h (Save toggles in place · toast "See saved" opens Saved); a5 (Saved events); a1 (signed in · back to Saved (Save needed sign-in)); a2 (signed in · back to Saved (Save needed sign-in)); a2b (signed in · back to Saved (Save needed sign-in)); a2l (signed in · back to Saved (Save needed sign-in)); a2w (signed in · back to Saved (Save needed sign-in)) | es2 (none saved); b1 (event) |
| a9 | Settings · profile, sign-in methods, reminders | Account and auth | a5 (Settings); bo1 (back / Unblock); fb1 (Send); nm1 (Save); pwd1 (Save password); ph4 (toast closes, stays on Settings); ap1 (System / Light / Dark (saved, sheet closes)); ec1 (back); ec1e (back); ec3 (toast closes, stays on Settings); sx1p (Confirm (passkey added) / back); a9r (Keep it / close); oe1 (Email settings (Daily sales email toggle)) | da1 (Delete account); a10 (Log out); bo1 (Blocked organisers); fb1 (Send feedback); nm1 (Name); ph1 (Phone); ap1 (Appearance); sx1e (Email (confirm it's you first)); sx1p (Password · Set one / Add a passkey (confirm it's you first)); a9r (Google (Connected) · remove) |
| a10 | Log out · confirmation | Account and auth | a5 (Log out); a9 (Log out) | a11 (Log out); a5 (Cancel) |
| a11 | Signed out · back to Discover | Account and auth | a10 (Log out); sx1 (Confirm (delete account)) | d1 (Discover) |
| a12 | After paying as a guest · save tickets to an account | Checkout | s06 (guest buyer); s06a (guest buyer) | a2 (Continue as email (code)); a1 (Continue with Google); s07 (Not now); s07a (Not now (Android)) |
| c1 | Create event · full length (start + end, rich description) | Organiser create, manage, payouts | d1 (Sell tickets); s16 (New free event); s18 (verified: create paid event); me1 (+ new / Edit draft / add new event); m0 (Edit); m13 (Edit / Duplicate); m0c (Duplicate as a new event); c1m (Save dates and passes / back); pr1 (Sell tickets); gs1 (Sell tickets) | s11 (free event with 100+ guests); m0 (Publish); me1 (Save draft); c1m (Runs over several days?) |
| p1 | Get featured · pick dates and pay (from fe2) | Featured | fe2 (Pick dates) | fe3 (Pay GH¢ 713.92 with MoMo (price + Paystack 1.95%, verified)) |
| b1 | Event page · calendar, share, save | Event page | d1 (event card); sr1 (result); b11 (event row); b10 (event row); nw1 (cached event row); sk2 (loaded); b6 (Back to event); b2 (Add / close); b3 (Share / close); b9 (Done); b5 (event card in More from Kasa / More like this / close); ev1 (event card in More from Kasa / More like this); ev2 (event card in More from Kasa / More like this); ev3 (event card in More from Kasa / More like this); b1s (event card in More from Kasa / More like this / back to top / back); b1h (timer ends: hold released); wo2 (Back to event / Leave waitlist); b6 (Leave waitlist (toast with Undo) / Back to event); tw2 (Back to event); s03m (back); s04x (Back to event); a8 (event); a1 (signed in · back to the event they were on); a2 (signed in · back to the event they were on); a2b (signed in · back to the event they were on); a2l (signed in · back to the event they were on); a2w (signed in · back to the event they were on); wa17 (Buy on myticket.gh (WhatsApp sales off)); wa1 (Event details); d1 (Featured event card) | sk2 (slow load); s03 (Get tickets); b2 (Calendar); b3 (Share); a8 (Save toggles in place · toast "See saved" opens Saved); b8 (··· Report); b10 (host card); b5 (sold out); ev1 (sales ended); ev2 (event ended); ev3 (cancelled); ev4 (postponed); ev5 (private link); ev6 (bad link); sp1 (organiser cap hit); b1s (scroll down: lineup, Good to know, related rows); s03m (Get tickets (event over several days)); wa1 (Get tickets on WhatsApp) |
| b1h | Event page · back from checkout, tickets still held until the timer ends (t127u F-11) | Event page | s04 (close (tickets stay held until the timer ends)); s05c (Back to event (tickets stay held)) | s04 (Continue (held tickets)); s03 (Get tickets); b1 (timer ends: hold released); sk2 (slow load); b2 (Calendar); b3 (Share); a8 (Save toggles in place · toast "See saved" opens Saved); b8 (··· Report); b10 (host card); b5 (sold out); ev1 (sales ended); ev2 (event ended); ev3 (cancelled); ev4 (postponed); ev5 (private link); ev6 (bad link); sp1 (organiser cap hit); wa1 (Get tickets on WhatsApp) |
| b2 | Add to calendar · from event page or ticket | Event page | b1 (Calendar); b1h (Calendar); s07 (calendar); b7 (Add to calendar); s07a (calendar); pp3 (Add new date to calendar) | b1 (Add / close); s07 (close (opened from the ticket)); pp3 (close (opened from pp3)) |
| b3 | Share an event · WhatsApp first | Event page | b1 (Share); b1s (Share); b1h (Share); b7 (Share); es4 (Share on WhatsApp); m0 (Share); s10 (share event); s10f (Share event) | b1 (Share / close); s07 (close (opened from the ticket)) |
| b4 | Message the host · DEFERRED, no entry at launch | Event page | DEFERRED: entry removed (v11/v12) | DEFERRED |
| b5 | Sold out · join the waitlist (no counters) · related rows move up (t127u) | Event page | b1 (sold out); b1h (sold out) | b6 (Join waitlist); b1 (event card in More from Kasa / More like this / close); b10 (More from Kasa Collective: See all); sr1 (More like this in Accra: See all) |
| b6 | You're on the waitlist | Event page | b5 (Join waitlist); sp1 (Join waitlist); s06R (Join the waitlist); em6 (Join the waitlist); wa19 (Join the waitlist); s04x (Join the waitlist) | b1 (Back to event); em2 (spot opens); wo3 (spot opens); b1 (Leave waitlist (toast with Undo) / Back to event) |
| b7 | Cancel registration · free event, confirm | Tickets | a6 (free ticket: cancel) | a6 (Confirm cancel / Keep my ticket); b2 (Add to calendar); b3 (Share) |
| b8 | Report an event · reasons sheet | Event page | b10 (··· Report or block organiser); b1 (··· Report); b1s (Report this event); b1h (··· Report) | b9 (Send) |
| b9 | Report sent · thanks + block option | Event page | b8 (Send) | b1 (Done); ad5 (report lands in queue) |
| b10 | Host profile · upcoming and past (no Follow at launch) | Buyer discovery | d1 (host name); b1 (host card); ev2 (More from host / More from Kasa Collective: See all); b5 (More from Kasa Collective: See all); ev1 (More from Kasa Collective: See all); ev3 (More from Kasa Collective: See all); b1s (More from Kasa Collective: See all); b1h (host card) | b1 (event row); b8 (··· Report or block organiser) |
| b11 | Category page · Music in Accra, with filters | Buyer discovery | d1 (category chip / category chip (Concert, Church, Party, Conference)) | b12 (Filters); b1 (event row) |
| b12 | Filters sheet · opened from the Discover search bar (d1) or a category page | Buyer discovery | d1 (filter button); b11 (Filters) | d1 (Show events) |
| m0 | Manage event · hub (organiser), full length | Organiser create, manage, payouts | s11 (Pay / publish); c1 (Publish); me1 (event row); m15 (Save); m16 (Save); m18 (Save); md1 (Move date and tell buyers); m1 (back to Manage event / Done); m3 (back to Manage event); m8 (back to Manage event); m10 (back to Manage event); s10 (back to Manage event); qp1 (back); pl1 (back); c1l (Save / back); s10f (back to Manage event); s12 (close (organiser)); m10 (Done); wm1 (Save); fe4 (back to Manage event) | s10 (dashboard / See dashboard); b3 (Share); c1 (Edit); s12 (Scan); m1 (Tickets); m3 (Coupons); m8 (Guests); m10 (Hosts and gate staff); m15 (Visibility); m16 (Getting in); m18 (Ticket QR and Wallet); m13 (··· actions); qp1 (Share kit); pl1 (Promoter links); c1l (Lineup and Good to know); m0f (free event: free tickets running out); s10f (See dashboard (free event, 90+ of the free 100 used)); wm1 (WhatsApp sales); fe4 (Featured) |
| m1 | Ticket types · sales periods (reorder later) | Organiser create, manage, payouts | m0 (Tickets); m2 (Save) | m2 (ticket type); m0 (back to Manage event / Done) |
| m2 | Ticket type · edit with its own sales period | Organiser create, manage, payouts | m1 (ticket type) | m1 (Save) |
| m3 | Coupons · list | Organiser create, manage, payouts | m0 (Coupons); m4 (Create); m5 (back / Invalidate); m4z (Create coupon) | m4 (Create / add coupon); m5 (coupon); m0 (back to Manage event) |
| m4 | Create coupon · code, % or GH¢, limit, expiry | Organiser create, manage, payouts | m3 (Create / add coupon); m4z (back) | m3 (Create); m4z (100% off) |
| m5 | Coupon detail · redemptions + invalidate | Organiser create, manage, payouts | m3 (coupon) | m3 (back / Invalidate) |
| m6 | Registration questions · DEFERRED, no entry at launch | Organiser create, manage, payouts | DEFERRED: entry removed (v11/v12) | DEFERRED |
| m7 | Buyer sees questions · DEFERRED, no entry at launch | Checkout | DEFERRED: entry removed (v11/v12) | DEFERRED |
| m8 | Guest list · search, sort, check in, not going | Organiser create, manage, payouts | s10 (Guest list); m0 (Guests); m9 (Check in); m0f (Guests); m8g (Add guest and send ticket / close); s10f (Guest list); m8d (close (after the download)) | m9 (guest / ⋯ More); m0 (back to Manage event); s12 (scan); m8g (Add a guest-list ticket); m8d (Download list) |
| m9 | Guest detail · manual check-in | Organiser create, manage, payouts | m8 (guest / ⋯ More) | m8 (Check in) |
| m10 | Hosts and gate staff · roles, remove, unlock a scanner | Organiser create, manage, payouts | s10 (Gate staff); m0 (Hosts and gate staff); m11 (back); sx1 (Confirm (co-host or gate staff added)); m0f (Hosts and gate staff); m10r (back); s10f (Gate staff); sc7 (Wait (unlocks itself after 5 min)) | m11 (Add a person); m0 (back to Manage event); m10r (See details); sc7 (Unlock a locked scanner); m0 (Done) |
| m11 | Add a host · by email or phone, pick a role | Organiser create, manage, payouts | m10 (Add a person) | sx1 (Send invite (confirm it's you first)); m10 (back); sc0 (gate staff opens their personal link) |
| m12 | Message all guests · DEFERRED, no entry at launch | Organiser create, manage, payouts | DEFERRED: entry removed (v11/v12) | DEFERRED |
| m13 | Event actions · edit, move date, duplicate, cancel | Organiser create, manage, payouts | m0 (··· actions); md2 (Back to Manage event / back arrow) | c1 (Edit / Duplicate); m14 (Cancel event); md1 (Move to a new date); md2 (Move to a new date (no changes left)) |
| m14 | Cancel event · how refunds work + strong confirm | Organiser create, manage, payouts | m13 (Cancel event); md2 (Cancel event) | oe2 (confirmation email); em1 (buyer refund emails); sx1 (Cancel event (confirm it's you first)) |
| m15 | Visibility and capacity | Organiser create, manage, payouts | m0 (Visibility) | m0 (Save) |
| m16 | Getting in · location instructions | Organiser create, manage, payouts | m0 (Getting in) | m0 (Save) |
| m17 | Gate scanner options · DEFERRED, no entry at launch | Organiser create, manage, payouts | DEFERRED: entry removed (v11/v12) | DEFERRED |
| w1 | Add to Apple Wallet · iPhone · backup pass explainer (from ticket s07 or s06) | Tickets | s06 (Add to Apple Wallet (iPhone)); s06L (Add to Apple Wallet); s07 (Add to Apple Wallet (iPhone)) | w2 (Add to Apple Wallet) |
| w1a | Add to Google Wallet · backup pass explainer, Android (t127u F-04) | Tickets | s06a (Add to Google Wallet); s07a (Add to Google Wallet) | gw1 (Add to Google Wallet); s07a (close) |
| w2 | Apple Wallet pass · fixed single-use backup QR (mock) | Tickets | w1 (Add to Apple Wallet); s08 (Apple Wallet) | s12 (backup QR scanned (single use)) |
| t1 | Transfer · enter friend's email or phone (from s07 Transfer) | Tickets | mt1 (Send ticket 2 to a friend); mt2 (Send); s07 (Transfer); t2 (Cancel); s07a (Transfer); s07m (Transfer) | t2 (Continue) |
| t2 | Transfer · confirm | Tickets | t1 (Continue) | t3 (Transfer ticket); t1 (Cancel) |
| t3 | Transfer · sent | Tickets | t2 (Transfer ticket) | t5 (Back to my tickets); t4 (friend gets email); tk2 (sender later opens the sent ticket); t6 (Cancel transfer); t7 (not claimed by the cut-off (1 hour before)) |
| t4 | Recipient · claim a transferred ticket (link from email) | Tickets | t3 (friend gets email) | t4b (Claim ticket) |
| t5 | My tickets · sender after transfer (transferred state) | Tickets | t3 (Back to my tickets) | a6 (same screen, updated) |
| m18 | Ticket QR and Wallet · organiser event setting (from m0) | Organiser create, manage, payouts | m0 (Ticket QR and Wallet) | m0 (Save) |
| s03 | Choose tickets · sheet step 1 (squad tier) | Checkout | b1 (Get tickets); ev4 (Get tickets); ev5 (Get tickets); b1s (Get tickets); b1h (Get tickets); tw2 (Start again); s04 (back); a1 (signed in · back to checkout (tickets still held)); a2 (signed in · back to checkout (tickets still held)); a2b (signed in · back to checkout (tickets still held)); a2l (signed in · back to checkout (tickets still held)); a2w (signed in · back to checkout (tickets still held)) | s04 (Continue) |
| s04 | Checkout · sheet step 2 (MoMo first, guest) | Checkout | b1h (Continue (held tickets)); s03 (Continue); nw2 (Try again); wo1 (Pay now); s05 (Pay another way); s04c (Use coupon); s04d (Pay without a coupon); tw1 (Add 5 minutes / Keep going); s03m (Continue); wa9 (Pay by link instead); wa12 (Pay by link); wa11 (Pay by link (separate link message)) | s04b (Pay by card); s05 (Pay with MoMo); nw2 (connection lost); s04c (Have a coupon? Add); tw1 (2 minutes left on the hold); s03 (back); b1h (close (tickets stay held until the timer ends)); s04x (Pay (organiser at their sales limit)) |
| s04b | Pay by card · Paystack secure popup | Checkout | s04 (Pay by card); s05b (Pay by card instead) | s06 (paid); s06a (paid (Android)) |
| s05 | Payment pending · approve on phone | Checkout | s04 (Pay with MoMo); s05b (Try again); nw2 (Check payment status); s05g (OK, keep waiting / close) | s06 (approved); s05b (not approved); nw2 (connection lost); s04 (Pay another way); s06a (approved (Android)); s05g (Resend prompt / Pay another way while the first prompt is still open); s05c (prompt ended, no answer from MTN yet) |
| s05b | Payment not approved · error state | Checkout | s05 (not approved); s05g (Check payment status (not approved)); s05c (Check payment status (not approved)) | s05 (Try again); s04b (Pay by card instead); s05c (Check payment status (MTN not sure yet)); s06 (Check payment status (approved after all)) |
| s06 | Payment confirmed · iPhone (Android: s06a) | Checkout | s05 (approved); s04b (paid); s05g (Check payment status (approved)); s05b (Check payment status (approved after all)); s05c (Check payment status (approved) / MTN confirms); pw1 (Not now / done) | a12 (guest buyer); s07 (Open my ticket); w1 (Add to Apple Wallet (iPhone)); pw1 (first ticket on iPhone); s08 (email sent) |
| s06a | Payment confirmed · Android (Add to Google Wallet → gw1) (t127u F-04) | Checkout | s05 (approved (Android)); s04b (paid (Android)); pw1a (Install / Not now / close) | a12 (guest buyer); s07a (Open my ticket); w1a (Add to Google Wallet); pw1a (first ticket on Android); s08 (email sent) |
| s07 | Live ticket · rotating QR · iPhone (Android: s07a) | Tickets | b2 (close (opened from the ticket)); b3 (close (opened from the ticket)); s06 (Open my ticket); a12 (Not now); s06L (Open my ticket); em7 (Open my ticket); a6 (Open ticket); s08 (Open my live ticket); fm3 (Open ticket); em3 (Open my live ticket); t4b (code OK); tk1 (Show my QR); tk5 (ticket card); tk6 (Try again / Show backup code); t6 (Open my ticket); t7 (Show my QR); pp3 (Open my ticket); wa10 (Open my tickets); wa13 (Open my tickets); wa15 (Open my tickets) | t1 (Transfer); w1 (Add to Apple Wallet (iPhone)); b2 (calendar); tk1 (sending closed (2 h before doors)); tk3 (refunded or event cancelled); tk4 (event ended); tk6 (never opened, no signal); fm1 (back (guest, opened from Find my tickets)); a6 (back (signed in)); tk7 (event cancelled, part of the refund waits for a My Ticket check) |
| s07a | Live ticket · Android (Add to Google Wallet → gw1) (t127u F-04) | Tickets | s06a (Open my ticket); a12 (Not now (Android)); a6 (Open ticket (Android)); s08 (Open my live ticket (Android)); fm3 (Open ticket (Android)); em3 (Open my live ticket (Android)); t4b (code OK (Android)); tk1 (Show my QR (Android)); tk5 (ticket card (Android)); tk6 (Try again / Show backup code (Android)); w1a (close); pp3 (Open my ticket (Android)); wa10 (Open my tickets (Android)); wa13 (Open my tickets (Android)); wa15 (Open my tickets (Android)) | t1 (Transfer); w1a (Add to Google Wallet); b2 (calendar); tk1 (sending closed (2 h before doors)); tk3 (refunded or event cancelled); tk4 (event ended); tk6 (never opened, no signal); fm1 (back (guest, opened from Find my tickets)); a6 (back (signed in)); tk7 (event cancelled, part of the refund waits for a My Ticket check (Android)) |
| s08 | Ticket email · mobile mail app | Emails and WhatsApp | system: after payment; s06 (email sent); s06a (email sent); wa10 (email copy (if given)) | s07 (Open my live ticket); w2 (Apple Wallet); gw1 (Google Wallet); s07a (Open my live ticket (Android)) |
| s16 | Signed in · free events now, paid needs Get paid | Organiser create, manage, payouts | a5 (Sell tickets (no events)) | c1 (New free event); s17 (Set up Get paid) |
| s17 | Get paid setup · saves a Paystack Transfer recipient (no subaccount, D-144) | Organiser create, manage, payouts | s16 (Set up Get paid); gp1 (Upload Ghana Card again) | s18 (Submit); ad3 (Get paid submitted (staff queue)) |
| s18 | Get paid status · pending → verified | Organiser create, manage, payouts | s17 (Submit); gp1 (Send for checking) | gp1 (rejected); c1 (verified: create paid event) |
| s10 | Event dashboard · held payouts | Organiser create, manage, payouts | m0 (dashboard / See dashboard); oe1 (Open dashboard); sp2 (back); rp1 (back to dashboard); lr2 (Back to dashboard); m0c (back to dashboard); db1 (back); db2 (back); db3 (Pay (sales reopen once Paystack confirms)) | es4 (0 sold); sp2 (GH¢3,000 cap reached); m8 (Guest list); m10 (Gate staff); oe1 (daily summary email); me2 (See all payouts); lm1 (How limits work); b3 (share event); m0 (back to Manage event); db2 (sales paused: money owed (system)) |
| s11 | Free event setup · 100 free + top-up | Organiser create, manage, payouts | c1 (free event with 100+ guests) | m0 (Pay / publish) |
| s12 | Scanner · pure black | Gate scanner | gw1 (backup QR scanned (single use)); m0 (Scan); m8 (scan); sc1 (pack ready); s13a (Next scan); s13b (Next scan); s13c (Next scan); sc3 (Next scan); sc4 (Admit); w2 (backup QR scanned (single use)); sc6 (Back to scanning QR codes); sc8 (Back to scanning QR codes) | s13a (valid); s13b (invalid); s13c (already scanned); sc3 (wrong event); sc4 (Find by name or phone); sc5 (Enter backup code); m0 (close (organiser)); sc1 (close (gate staff)) |
| s13a | Verdict · VALID | Gate scanner | s12 (valid); sc5 (code OK) | s12 (Next scan) |
| s13b | Verdict · INVALID | Gate scanner | s12 (invalid) | s12 (Next scan) |
| s13c | Verdict · ALREADY SCANNED (amber) | Gate scanner | s12 (already scanned); sc5 (code already used) | s12 (Next scan) |
| s13d | Verdict · WRONG ZONE (amber) · DEFERRED with m17 | Gate scanner | DEFERRED: entry removed (v11/v12) | DEFERRED |
| sr1 | Search results · all-in prices with decimals | Buyer discovery | d1 (type search); b5 (More like this in Accra: See all); ev1 (More like this in Accra: See all); ev2 (More like this in Accra: See all); ev3 (More like this in Accra: See all); b1s (More like this in Accra: See all) | sr2 (0 results); b1 (result) |
| sr2 | Search · no results (try another city or date) | Buyer discovery | sr1 (0 results) | d1 (try city / date chip) |
| es1 | Empty · My tickets (none yet) | Tickets | a6 (no tickets) | d1 (Find events); fm1 (Find my tickets) |
| es2 | Empty · Saved (none) | Account and auth | a8 (none saved) | d1 (Find events) |
| es3 | Empty · city with no events | Buyer discovery | d1 (city has no events) | d1 (Browse Accra / next weekend); a6 (account icon (signed in) or sign-in sheet a1) |
| es4 | Empty · organiser event with no sales yet | Organiser create, manage, payouts | s10 (0 sold) | b3 (Share on WhatsApp); qp1 (Get QR poster) |
| ev1 | Event state · sales ended · related rows move up (t127u) | Event page | b1 (sales ended); b1h (sales ended) | b1 (event card in More from Kasa / More like this); b10 (More from Kasa Collective: See all); sr1 (More like this in Accra: See all); d1 (Browse events / Find other events / close) |
| ev2 | Event state · event ended (past) · related rows move up (t127u) | Event page | b1 (event ended); b1h (event ended) | b10 (More from host / More from Kasa Collective: See all); b1 (event card in More from Kasa / More like this); sr1 (More like this in Accra: See all); d1 (Browse events / Find other events / close) |
| ev3 | Event state · cancelled (refund note) · related rows move up (t127u) | Event page | b1 (cancelled); b1h (cancelled); em1 (event page now cancelled) | d1 (Find other events / Browse events / Find other events / close); b1 (event card in More from Kasa / More like this); b10 (More from Kasa Collective: See all); sr1 (More like this in Accra: See all) |
| ev4 | Event state · postponed (new date) | Event page | b1 (postponed); b1h (postponed); pp0 (back) | s03 (Get tickets); pp0 (Keep or refund) |
| ev5 | Event state · private link (unlisted) | Event page | b1 (private link); b1h (private link) | s03 (Get tickets) |
| ev6 | Event not found (404) | Event page | b1 (bad link); b1h (bad link) | a6 (account icon (signed in) or sign-in sheet a1); d1 (Browse events); fm1 (Find my tickets) |
| fm1 | Find my tickets · enter email or phone | Tickets | d1 (footer: Find my tickets); ev6 (Find my tickets); es1 (Find my tickets); a6 (Missing a ticket?); fm4 (Try another); fm2 (Use a different email); cx2 (Use a different email); s07 (back (guest, opened from Find my tickets)); s07a (back (guest, opened from Find my tickets)); pp0 (Find my tickets (then keep or refund from the ticket)); wa10 (find later by phone number) | fm2 (Send code) |
| fm2 | Find my tickets · enter code | Tickets | fm1 (Send code); cx2 (Send a new code) | fm3 (code OK / Verify (code OK)); fm4 (sent (same answer whether or not tickets exist, S31)); fm1 (Use a different email); cx2 (code expired) |
| fm3 | Find my tickets · tickets found | Tickets | fm2 (code OK / Verify (code OK)) | s07 (Open ticket); a1 (Save to an account); s07a (Open ticket (Android)) |
| fm4 | Find my tickets · same answer whether or not tickets exist | Tickets | fm2 (sent (same answer whether or not tickets exist, S31)); hp1 (back (opened from fm4)) | fm1 (Try another); hp1 (Contact support) |
| wo1 | Waitlist offer · pay within 1 hour (countdown) | Checkout | em2 (Pay); wo3 (Pay now) | s04 (Pay now); wo2 (1 hour passes) |
| wo2 | Waitlist offer · expired | Checkout | wo1 (1 hour passes) | b1 (Back to event / Leave waitlist) |
| sp1 | Sales paused · buyer view on event page | Event page | b1 (organiser cap hit); b1h (organiser cap hit) | b6 (Join waitlist) |
| sp2 | Sales paused · organiser limit reached (why + next) | Organiser create, manage, payouts | s10 (GH¢3,000 cap reached); hp1 (back (opened from sp2)) | s10 (back); lr1 (Request higher limit); hp1 (Contact support) |
| gp1 | Get paid · needs a fix (name mismatch) | Organiser create, manage, payouts | s18 (rejected); ad4 (Needs fix sent to organiser) | s18 (Send for checking); s17 (Upload Ghana Card again) |
| me1 | My events · drafts, live, ended (from account menu "Sell tickets") | Organiser create, manage, payouts | a5 (Sell tickets (has events)); c1 (Save draft); me2 (back); m0f (back) | m0 (event row); c1 (+ new / Edit draft / add new event); me2 (Payouts) |
| me2 | Payouts · history and statement | Organiser create, manage, payouts | me1 (Payouts); s10 (See all payouts); po1 (back); po2 (Back to Payouts); oe4 (See payout details); po3 (back) | me1 (back); po1 (Change (payout account)); oe4 (payout sent (system email + WhatsApp)); po3 (Transfer failed (system)) |
| oe1 | Organiser email · daily sales summary | Emails and WhatsApp | system: daily, on days with sales (on by default); s10 (daily summary email) | s10 (Open dashboard); a9 (Email settings (Daily sales email toggle)) |
| oe2 | Organiser email · event cancelled confirmation | Emails and WhatsApp | m14 (confirmation email) | rp1 (See refund progress); rp1w (See refund progress (part waits for a My Ticket check)) |
| em1 | Buyer email · event cancelled, refund (ticket price only) | Emails and WhatsApp | m14 (buyer refund emails) | ev3 (event page now cancelled); d1 (Find other events) |
| em2 | Buyer email · waitlist offer (1 hour to pay) | Emails and WhatsApp | b6 (spot opens) | wo1 (Pay) |
| em3 | Buyer email · day-of reminder | Emails and WhatsApp | system: morning of the event | s07 (Open my live ticket); s07a (Open my live ticket (Android)) |
| em4 | Buyer email · sign-in code | Emails and WhatsApp | a2 (code email) | a2 (type the code) |
| wo3 | WhatsApp · waitlist offer message | Emails and WhatsApp | b6 (spot opens); wa14 (spot opens (waitlist offer)) | wo1 (Pay now) |
| lg1 | Legal · Terms of use | Legal | d1 (footer: Terms); a1 (Terms) | d1 (back arrow) |
| lg2 | Legal · Privacy (Ghana Data Protection Act, 2012) | Legal | d1 (footer: Privacy); a1 (Privacy) | d1 (back arrow) |
| lg3 | Legal · Refund policy (ticket price only) | Legal | d1 (footer: Refund policy); a7 (refund line) | d1 (back arrow) |
| nw1 | Offline banner · Discover (cached) | Buyer discovery | d1 (no connection) | a6 (My tickets / account icon (signed in) or sign-in sheet a1); b1 (cached event row) |
| nw2 | Network error · checkout retry | Checkout | s04 (connection lost); s05 (connection lost) | s04 (Try again); s05 (Check payment status) |
| sk1 | Loading skeleton · Discover | Buyer discovery | system: slow load; d1 (slow load) | d1 (loaded); a6 (account icon (signed in) or sign-in sheet a1) |
| sk2 | Loading skeleton · event page | Event page | system: slow load; b1 (slow load); b1h (slow load) | b1 (loaded) |
| sk3 | Loading skeleton · My tickets | Tickets | system: slow load; a6 (slow load) | a6 (loaded) |
| mt1 | Multi-ticket · one QR per person (2 × GA), swipe | Tickets | a6 (order with 2+ tickets); cx3 (Open my tickets) | t1 (Send ticket 2 to a friend); tk5 (some tickets sent or refunded) |
| mt2 | Multi-ticket · Crew of 4, send each friend their own | Tickets | a6 (Crew of 4 order) | t1 (Send) |
| da1 | Delete account · confirmation (from a9) | Account and auth | a9 (Delete account); d1 (footer Delete my data (sign in first if needed)) | sx1 (Delete account (confirm it's you first)) |
| pw1 | Add to Home Screen tip · iPhone Safari (after first ticket) | Checkout | system: after first ticket; s06 (first ticket on iPhone) | s06 (Not now / done) |
| sc1 | Scanner · offline pack syncing | Gate scanner | sc2 (Try again); s12 (close (gate staff)); sc0 (Open scanner (right code, gate pack downloads)) | s12 (pack ready); sc2 (download failed) |
| sc2 | Scanner · sync failed | Gate scanner | sc1 (download failed) | sc1 (Try again); sc4 (Find guest by name) |
| sc3 | Scanner verdict · WRONG EVENT | Gate scanner | s12 (wrong event) | s12 (Next scan) |
| sc4 | Scanner · find guest by name | Gate scanner | sc2 (Find guest by name); s12 (Find by name or phone); sc6 (Find guest by name instead) | s12 (Admit) |
| ax1 | Accessibility spec for the build | Board | board only (spec, wide or dark variant) | board only |
| md1 | Move to a new date · organiser (from m13) | Organiser create, manage, payouts | m13 (Move to a new date) | m0 (Move date and tell buyers); em5 (buyers told by email + WhatsApp); oe3 (organiser confirmation) |
| em5 | Buyer email · date changed, keep or refund | Emails and WhatsApp | md1 (buyers told by email + WhatsApp) | pp1 (Keep my ticket / Get ticket price back) |
| pp1 | Date changed · buyer chooses keep or refund | Tickets | em5 (Keep my ticket / Get ticket price back) | pp3 (keep (default if no answer)); pp2 (refund, within 14 days) |
| pp2 | Date changed · refund requested | Tickets | pp1 (refund, within 14 days) | d1 (Find other events); rc1 (See receipt) |
| pp3 | Date changed · ticket kept | Tickets | b2 (close (opened from pp3)); pp1 (keep (default if no answer)) | s07 (Open my ticket); b2 (Add new date to calendar); s07a (Open my ticket (Android)) |
| oe3 | Organiser email · date moved, refund window | Emails and WhatsApp | md1 (organiser confirmation) | rp1 (See refund progress) |
| lm1 | How limits work · organiser help (from s10) | Organiser create, manage, payouts | s10 (How limits work) | lr1 (Request higher limit) |
| lr1 | Request a higher limit · organiser (from sp2) | Organiser create, manage, payouts | lm1 (Request higher limit); sp2 (Request higher limit) | lr2 (Send request); ad8 (request lands in queue) |
| lr2 | Limit request sent · pending review | Organiser create, manage, payouts | lr1 (Send request); ad8 (decision sent to organiser) | s10 (Back to dashboard) |
| hp1 | Help centre (from a5, fm4, sp2) | Help and public pages | s05c (Need help? Help centre); s06R (Need help? Help centre); fm4 (Contact support); cx2 (Need help? Help centre); tk1 (Need help? Help centre); tk2 (Need help? Help centre); tk3 (Need help? Help centre); tk4 (Need help? Help centre); tk6 (Need help? Help centre); t7 (Need help? Help centre); tk7 (Need help? Help centre); a5 (Help and WhatsApp); nm1 (Need help? Help centre); pwd1 (Need help? Help centre); ph1 (Need help? Help centre); ph2 (Need help? Help centre); ph3 (Need help? Help centre); cx1 (Need help? Help centre); a2w (Need help? Help centre); a2l (Need help? Help centre); ec1 (Need help? Help centre); ec1e (Need help? Help centre); ec2 (Need help? Help centre); ec2e (Need help? Help centre); ec4 (Need help? Help centre); ph2e (Need help? Help centre); ph3e (Need help? Help centre); a3v (Need help? Help centre); sx1p (Need help? Help centre); a3ve (Need help? Help centre); sp2 (Contact support); po1 (Need help? Help centre); po2 (Need help? Help centre); fp1 (Need help? Help centre); po3 (Need help? Help centre); db1 (Need help? Help centre); db3 (Need help? Help centre); md2 (Need help? Help centre); pp0 (Need help? Help centre); ct2 (Help centre); wa16 (Talk to a person (separate support number)) | fq1 (help topic); ct1 (Email help); a5 (back (to the page that opened Help)); fm4 (back (opened from fm4)); sp2 (back (opened from sp2)) |
| fq1 | FAQs page (footer) | Help and public pages | d1 (footer FAQs); hp1 (help topic) | d1 (back) |
| pr1 | Pricing page (from d1 "See pricing") | Help and public pages | d1 (See pricing / footer Pricing) | c1 (Sell tickets) |
| ct1 | Contact us page (footer) | Help and public pages | po2 (Not you? Freeze payouts (contact support, payouts frozen)); po3 (Contact support); oe5 (Contact support); d1 (footer Contact us); hp1 (Email help) | ct2 (Send message) |
| ck1 | Legal · Cookies (footer) | Legal | d1 (footer Cookies) | d1 (back arrow) |
| gs1 | Gate scanner page (footer) | Help and public pages | d1 (footer Gate scanner) | c1 (Sell tickets) |
| rc1 | Receipt detail (from a7) | Tickets | a7 (Receipt); tk3 (See receipt); tk7 (See receipt); pp2 (See receipt) | a7 (back) |
| bo1 | Blocked organisers (from a9) | Account and auth | a9 (Blocked organisers) | a9 (back / Unblock) |
| fb1 | Send feedback (from a9) | Account and auth | tk4 (Rate this event (feedback form)); a9 (Send feedback) | a9 (Send) |
| t4b | Recipient · enter the email code to claim (from t4) | Tickets | t4 (Claim ticket) | s07 (code OK); cx3 (claim link used or expired); s07a (code OK (Android)) |
| gw1 | Google Wallet pass · fixed single-use backup QR (from s08) | Tickets | s08 (Google Wallet); w1a (Add to Google Wallet) | s12 (backup QR scanned (single use)) |
| rp1 | Refund progress · organiser (from oe2, oe3) | Organiser create, manage, payouts | oe2 (See refund progress); m0c (Refund progress); rp1w (My Ticket approves the rest (system)); oe3 (See refund progress) | s10 (back to dashboard) |
| sc5 | Scanner · enter backup code (5 tries) | Gate scanner | s12 (Enter backup code); sc8 (enter code again (5 new tries)) | s13a (code OK); s13c (code already used); sc6 (5 wrong tries) |
| sc6 | Scanner · backup code locked after 5 wrong tries | Gate scanner | sc5 (5 wrong tries) | sc4 (Find guest by name instead); s12 (Back to scanning QR codes); sc7 (organiser alerted) |
| ad1 | Admin · owner sign-in (only account allowed) | Admin (internal) | owner opens the admin address | ad1b (Sign in with Google) |
| ad2 | Admin · dashboard (queues and health) | Admin (internal) | ad5 (back arrow · or queue empty after Dismiss, Pause or Freeze); ad6 (back arrow · or queue empty after Release hold); ad7 (back arrow); ad8 (back arrow · or queue empty after Approve or Decline); ad9 (back arrow); ad10 (back arrow); ad11 (back arrow); ad12 (back arrow); ad3 (back arrow); ad1b (Use passkey or security key); ad1c (Confirm); ad14 (back arrow); ad5f (back arrow · or queue empty after Dismiss or Freeze); ad7w (back arrow); ad15 (back arrow); ad13 (back arrow) | ad3 (Organisers to verify); ad5 (Reported events); ad6 (Payouts held); ad7 (Refunds and disputes); ad8 (Limit requests); ad9 (Featured slots calendar); ad10 (Users); ad11 (Audit log); ad12 (Staff and roles); ad14 (Automatic rules); ad15 (Money owed); ad13 (Featured to review) |
| ad3 | Admin · organiser verification queue | Admin (internal) | ad2 (Organisers to verify); ad4 (Approve / Needs fix / back arrow); s17 (Get paid submitted (staff queue)) | ad4 (organiser row); ad2 (back arrow) |
| ad4 | Admin · organiser review detail | Admin (internal) | ad3 (organiser row) | ad3 (Approve / Needs fix / back arrow); gp1 (Needs fix sent to organiser) |
| ad5 | Admin · events moderation (reports) | Admin (internal) | ad2 (Reported events); b9 (report lands in queue); ad5f (Reports) | ad2 (back arrow · or queue empty after Dismiss, Pause or Freeze); ad5f (New events flagged) |
| ad6 | Admin · payouts and holds | Admin (internal) | ad2 (Payouts held) | ad2 (back arrow · or queue empty after Release hold) |
| ad7 | Admin · refunds and disputes | Admin (internal) | ad2 (Refunds and disputes); ad7w (Refund the rest / Keep waiting / back arrow · or Open tab) | ad2 (back arrow); ad7w (Waiting for you / Refund safety stop row) |
| ad8 | Admin · sales-limit requests | Admin (internal) | ad2 (Limit requests); lr1 (request lands in queue) | ad2 (back arrow · or queue empty after Approve or Decline); lr2 (decision sent to organiser) |
| ad9 | Admin · featured slots calendar (live at launch) | Admin (internal) | ad2 (Featured slots calendar) | ad2 (back arrow); ad13 (To review) |
| ad10 | Admin · users and blocks | Admin (internal) | ad2 (Users) | ad2 (back arrow) |
| ad11 | Admin · audit log | Admin (internal) | ad2 (Audit log) | ad2 (back arrow) |
| sc7 | Organiser · unlock a locked scanner (from alert or m10) | Gate scanner | system: alert to the organiser when a scanner locks; sc6 (organiser alerted); m10 (Unlock a locked scanner) | sc8 (Unlock now); m10 (Wait (unlocks itself after 5 min)) |
| sc8 | Scanner · unlocked by the organiser | Gate scanner | sc7 (Unlock now) | s12 (Back to scanning QR codes); sc5 (enter code again (5 new tries)) |
| ad12 | Admin · staff and roles (owner only for now) | Admin (internal) | ad2 (Staff and roles) | ad2 (back arrow) |
| wm1 | Organiser · WhatsApp sales (per event, on by default) | Organiser create, manage, payouts | m0 (WhatsApp sales) | m0 (Save); wa1 (buyer opens shared WhatsApp link) |
| wa1 | WhatsApp · opened from the event page (code SUNSET19 pre-filled) | WhatsApp buying | b1 (Get tickets on WhatsApp); wm1 (buyer opens shared WhatsApp link); wa2 (pick an event / type code); wa17 (Did you mean / Accra Sunset Sessions); wa12 (Start again); b1h (Get tickets on WhatsApp) | wa3 (Buy tickets (2+ dates)); wa4 (Buy tickets); b1 (Event details); wa16 (Help) |
| wa2 | WhatsApp · buyer messages without a code (pick an event) | WhatsApp buying | buyer messages the My Ticket WhatsApp number; wa6 (Cancel); wa12 (Find other events / Cancel order); wa14 (Find other events (sales paused)); wa7 (Cancel); wa11 (Cancel order); wa13 (Cancel); wa17 (See events); wa7b (Cancel); wa18 (Cancel) | wa1 (pick an event / type code); wa17 (name not found) |
| wa3 | WhatsApp · pick a date (only when the event has more than one) | WhatsApp buying | wa1 (Buy tickets (2+ dates)) | wa4 (date picked / Fri 18 Dec · 9 PM / Sat 19 Dec · 9 PM) |
| wa4 | WhatsApp · pick a ticket type (all-in prices) | WhatsApp buying | wa1 (Buy tickets); wa3 (date picked / Fri 18 Dec · 9 PM / Sat 19 Dec · 9 PM); wa14 (Other tickets) | wa5 (ticket picked); wa14 (type sold out) |
| wa5 | WhatsApp · pick quantity 1–10 | WhatsApp buying | wa4 (ticket picked) | wa20 (quantity (paid ticket) / quantity (free event)) |
| wa20 | WhatsApp · name on ticket, paid and free (D-155) | WhatsApp buying | wa5 (quantity (paid ticket) / quantity (free event)) | wa6 (name sent (paid ticket)); wa13 (name sent (free event)) |
| wa6 | WhatsApp · order review, all-in price, 10-minute hold | WhatsApp buying | wa20 (name sent (paid ticket)) | wa8 (Pay); wa7 (Coupon or email); wa2 (Cancel); wa18 (2 minutes left on the hold) |
| wa7 | WhatsApp · coupon and email for a copy | WhatsApp buying | wa6 (Coupon or email) | wa8 (Pay); wa2 (Cancel); wa7b (coupon not accepted) |
| wa8 | WhatsApp · confirm MoMo number and network | WhatsApp buying | wa6 (Pay); wa7 (Pay); wa12 (Another number); wa11 (Another number); wa7b (Pay without coupon / Pay GH¢ 543.60); wa18 (Pay GH¢ 543.60) | wa9 (number + network / MTN / Telecel / AT Money) |
| wa9 | WhatsApp · MoMo prompt sent (Paystack charge, 3 minutes to approve) | WhatsApp buying | wa8 (number + network / MTN / Telecel / AT Money); wa11 (Try again); wa12 (Try again) | wa10 (approved, webhook verified + re-checked); wa11 (no approval in 3 min / declined); wa12 (not enough money); s04 (Pay by link instead) |
| wa10 | WhatsApp · paid → tickets delivered (only after verified webhook + re-check) | WhatsApp buying | wa9 (approved, webhook verified + re-checked) | s07 (Open my tickets); s08 (email copy (if given)); fm1 (find later by phone number); s07a (Open my tickets (Android)) |
| wa11 | WhatsApp · prompt timed out, or declined | WhatsApp buying | wa9 (no approval in 3 min / declined) | wa9 (Try again); wa12 (hold expired); wa2 (Cancel order); wa8 (Another number); s04 (Pay by link (separate link message)) |
| wa12 | WhatsApp · not enough money, then hold expired | WhatsApp buying | wa9 (not enough money); wa11 (hold expired); wa18 (hold ended) | wa9 (Try again); wa8 (Another number); wa1 (Start again); wa2 (Find other events / Cancel order); s04 (Pay by link) |
| wa13 | WhatsApp · free event: Confirm instead of Pay | WhatsApp buying | wa20 (name sent (free event)) | s07 (Open my tickets); wa2 (Cancel); s07a (Open my tickets (Android)) |
| wa14 | WhatsApp · sold out → waitlist; sales paused | WhatsApp buying | wa4 (type sold out) | wo3 (spot opens (waitlist offer)); wa4 (Other tickets); wa2 (Find other events (sales paused)) |
| wa15 | WhatsApp · TICKETS: resend my tickets | WhatsApp buying | buyer sends TICKETS; wa16 (TICKETS) | s07 (Open my tickets); s07a (Open my tickets (Android)) |
| wa16 | WhatsApp · HELP, support number, STOP / START | WhatsApp buying | buyer sends HELP, STOP or START; wa1 (Help) | wa15 (TICKETS); hp1 (Talk to a person (separate support number)) |
| wa17 | WhatsApp · event not found, or sold on the website only | WhatsApp buying | wa2 (name not found) | wa1 (Did you mean / Accra Sunset Sessions); b1 (Buy on myticket.gh (WhatsApp sales off)); wa2 (See events) |
| wa7b | WhatsApp · coupon not accepted (invalid, expired, used up) | WhatsApp buying | wa7 (coupon not accepted) | wa8 (Pay without coupon / Pay GH¢ 543.60); wa2 (Cancel) |
| wa18 | WhatsApp · hold ending soon (2 minutes left) | WhatsApp buying | wa6 (2 minutes left on the hold) | wa8 (Pay GH¢ 543.60); wa2 (Cancel); wa12 (hold ended) |
| fe1 | Get featured · pick a placement (from m0) | Featured | fe4 (Get featured); fe2 (Change placement) | fe2 (See preview) |
| fe2 | Get featured · preview how it looks | Featured | fe1 (See preview) | fe1 (Change placement); p1 (Pick dates) |
| fe3 | Get featured · receipt (Paystack verified), waiting for review | Featured | p1 (Pay GH¢ 713.92 with MoMo (price + Paystack 1.95%, verified)) | fe4 (My featured slots); ad13 (slot lands in the review queue) |
| fe4 | My featured slots · active, scheduled, waiting, ended, refused | Featured | m0 (Featured); fe3 (My featured slots); ad13 (Approve (owner) / Refuse and refund (Featured price back, Paystack fee not refunded, organiser told by WhatsApp + email)) | fe1 (Get featured); m0 (back to Manage event) |
| ad13 | Admin · featured review (approve or refuse) | Admin (internal) | fe3 (slot lands in the review queue); ad2 (Featured to review); ad9 (To review) | fe4 (Approve (owner) / Refuse and refund (Featured price back, Paystack fee not refunded, organiser told by WhatsApp + email)); ad2 (back arrow) |
| nm1 | Account · edit name | Account and auth | a9 (Name) | a9 (Save); hp1 (Need help? Help centre) |
| pwd1 | Account · set a password | Account and auth | sx1p (Confirm (set a password)) | a9 (Save password); hp1 (Need help? Help centre) |
| ph1 | Change phone · new number (from a9) | Account and auth | a9 (Phone) | ph2 (Send WhatsApp code); hp1 (Need help? Help centre) |
| ph2 | Change phone · WhatsApp code to the new number | Account and auth | ph1 (Send WhatsApp code); ph2e (Send a new code / back) | ph3 (Continue (code OK)); hp1 (Need help? Help centre); ph2e (wrong code) |
| ph3 | Change phone · email code (second check) | Account and auth | ph2 (Continue (code OK)); ph2e (Try again (code OK)); ph3e (Send a new code / back) | ph4 (Change number (email code OK)); hp1 (Need help? Help centre); ph3e (wrong code) |
| ph4 | Change phone · done (back on a9 with a toast) | Account and auth | ph3 (Change number (email code OK)); ph3e (Try again (code OK)) | a9 (toast closes, stays on Settings) |
| ap1 | Appearance picker · System / Light / Dark (from a9) | Account and auth | a9 (Appearance) | a9 (System / Light / Dark (saved, sheet closes)) |
| s04c | Checkout · coupon sheet, applied (from s04 "Have a coupon?") | Checkout | s04 (Have a coupon? Add); s04d (Try another code) | s04 (Use coupon); s04d (code not accepted) |
| s04d | Checkout · coupon not accepted (wrong, expired, used up) | Checkout | s04c (code not accepted) | s04 (Pay without a coupon); s04c (Try another code) |
| tw1 | Hold ending soon · 2 minutes left (over s04, extend once) | Checkout | s04 (2 minutes left on the hold) | s04 (Add 5 minutes / Keep going); tw2 (hold ended) |
| tw2 | Hold ended · start again | Checkout | tw1 (hold ended) | s03 (Start again); b1 (Back to event); s06L (late MoMo approval, tickets left); s06R (late MoMo approval, sold out) |
| cx1 | Sign-in code wrong (a2) | Account and auth | a2 (wrong code); a2w (wrong code) | a2 (Send a new code); a1 (Use a different email); hp1 (Need help? Help centre) |
| cx2 | Find my tickets · code expired (fm2) | Tickets | fm2 (code expired) | fm2 (Send a new code); fm1 (Use a different email); hp1 (Need help? Help centre) |
| cx3 | Claim code already used or expired (t4b) | Tickets | t4b (claim link used or expired) | mt1 (Open my tickets); d1 (Find events) |
| tk1 | Ticket · sending closed (s07) | Tickets | s07 (sending closed (2 h before doors)); s07a (sending closed (2 h before doors)) | s07 (Show my QR); hp1 (Need help? Help centre); s07a (Show my QR (Android)) |
| tk2 | Ticket · sent to someone else (s07) | Tickets | t3 (sender later opens the sent ticket); tk5 (sent ticket card) | d1 (Find events); hp1 (Need help? Help centre) |
| tk3 | Ticket · refunded or event cancelled (s07) | Tickets | s07 (refunded or event cancelled); tk5 (refunded ticket card); s07a (refunded or event cancelled); tk7 (refund sent (system)) | rc1 (See receipt); d1 (Find events); hp1 (Need help? Help centre) |
| tk4 | Ticket · event ended (s07) | Tickets | s07 (event ended); s07a (event ended) | fb1 (Rate this event (feedback form)); d1 (Find events); hp1 (Need help? Help centre) |
| tk5 | My tickets · mixed states (mt1) | Tickets | mt1 (some tickets sent or refunded) | s07 (ticket card); tk2 (sent ticket card); tk3 (refunded ticket card); s07a (ticket card (Android)) |
| tk6 | Ticket · open once with signal (offline, never opened) | Tickets | s07 (never opened, no signal); s07a (never opened, no signal) | s07 (Try again / Show backup code); hp1 (Need help? Help centre); s07a (Try again / Show backup code (Android)) |
| m0c | Manage event · cancelled state (after m14) | Organiser create, manage, payouts | sx1 (Confirm (cancel event, event now shows as cancelled)); rp1w (back) | rp1 (Refund progress); c1 (Duplicate as a new event); s10 (back to dashboard); rp1w (Refund progress (part waits for a My Ticket check)) |
| md2 | Move to a new date · no changes left (from m13) | Organiser create, manage, payouts | m13 (Move to a new date (no changes left)) | m14 (Cancel event); m13 (Back to Manage event / back arrow); hp1 (Need help? Help centre) |
| st1 | SPEC · Standard states on every screen | Board | board only (spec, wide or dark variant) | board only |
| st2 | SPEC · Empty lists | Board | board only (spec, wide or dark variant) | board only |
| st3 | SPEC · Buttons, fields, toasts | Board | board only (spec, wide or dark variant) | board only |
| ax2 | SPEC · Accessibility and iPhone Safari baseline | Board | board only (spec, wide or dark variant) | board only |
| ds2 | SPEC · Tokens and components (light + dark) | Board | board only (spec, wide or dark variant) | board only |
| rs1 | SPEC · Responsive rules (phone, tablet, desktop) | Board | board only (spec, wide or dark variant) | board only |
| d1-dk | Discover · dark (system setting) | Board | board only (spec, wide or dark variant) | board only |
| b1-dk | Event page · dark (system setting) | Board | board only (spec, wide or dark variant) | board only |
| s04-dk | Checkout · dark (system setting) | Board | board only (spec, wide or dark variant) | board only |
| s07-dk | Ticket · dark (system setting) | Board | board only (spec, wide or dark variant) | board only |
| a6-dk | Signed-in home · dark (system setting) | Board | board only (spec, wide or dark variant) | board only |
| m0-dk | Manage event · dark (system setting) | Board | board only (spec, wide or dark variant) | board only |
| a9-dk | Account settings · dark (system setting) | Board | board only (spec, wide or dark variant) | board only |
| ap1-dk | Appearance picker · dark | Board | board only (spec, wide or dark variant) | board only |
| a2w | Sign in with a WhatsApp code (from a1 · Use WhatsApp instead) | Account and auth | a1 (Use WhatsApp instead) | a3 (new account); a5 (returning user · only when sign-in started from the avatar menu); cx1 (wrong code); a2 (Use email instead); a1 (Change number / back); hp1 (Need help? Help centre); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a2l | Sign-in link opened in another browser (from the a2 email) | Account and auth | a2 (Sign in button in the email, opened in another browser) | a5 (Sign in here · only when sign-in started from the avatar menu); a1 (Cancel, it wasn't me); hp1 (Need help? Help centre); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| po1 | Change payout account · new MoMo number (from me2 · Change) | Organiser create, manage, payouts | me2 (Change (payout account)); po3 (Change payout account) | sx1 (Continue); me2 (back); hp1 (Need help? Help centre) |
| sx1 | Confirm it's you · 6-digit code, WhatsApp or passkey (payout change shown) | Organiser create, manage, payouts | da1 (Delete account (confirm it's you first)); m14 (Cancel event (confirm it's you first)); m11 (Send invite (confirm it's you first)); po1 (Continue); sx2 (Send a new code) | a11 (Confirm (delete account)); m0c (Confirm (cancel event, event now shows as cancelled)); m10 (Confirm (co-host or gate staff added)); po2 (Confirm (payout change)); sx2 (wrong or expired code) |
| sx2 | Confirm it's you · wrong or expired code | Organiser create, manage, payouts | sx1e (wrong or expired code (same as sx2)); sx1p (wrong or expired code (same as sx2)); sx1 (wrong or expired code) | ec1 (Confirm (right code, email change)); sx1 (Send a new code); po2 (Confirm (right code)) |
| po2 | Payout account changed · 24-hour hold + alert to old number | Organiser create, manage, payouts | sx1 (Confirm (payout change)); sx2 (Confirm (right code)) | me2 (Back to Payouts); ct1 (Not you? Freeze payouts (contact support, payouts frozen)); hp1 (Need help? Help centre) |
| ad1b | Admin · second step: passkey or security key (after Google) | Admin (internal) | ad1 (Sign in with Google); ad1c (Back to passkey) | ad2 (Use passkey or security key); ad1c (Use authenticator app instead / Use a recovery code) |
| ad1c | Admin · backup: authenticator app code or recovery code | Admin (internal) | ad1b (Use authenticator app instead / Use a recovery code) | ad2 (Confirm); ad1b (Back to passkey) |
| sx1e | Confirm it's you · email change (sx1 dialog over a9, code to the current email) | Account and auth | a9 (Email (confirm it's you first)) | ec1 (Confirm (email change)); sx2 (wrong or expired code (same as sx2)) |
| ec1 | Change email · new address (after Confirm it's you) | Account and auth | sx1e (Confirm (email change)); sx2 (Confirm (right code, email change)); ec1e (edit the email); ec2 (Change (email)); ec2e (Change (email)) | ec2 (Send code); ec1e (email already used by another account); a9 (back); hp1 (Need help? Help centre) |
| ec1e | Change email · already used by another account | Account and auth | ec1 (email already used by another account) | ec1 (edit the email); ec2 (Send code (with a different email)); a9 (back); hp1 (Need help? Help centre) |
| ec2 | Change email · 6-digit code sent to the new email | Account and auth | ec1 (Send code); ec1e (Send code (with a different email)); ec2e (Send a new code) | ec3 (Change email (right code, sends on the 6th digit)); ec2e (wrong or expired code); ec1 (Change (email)); hp1 (Need help? Help centre) |
| ec2e | Change email · wrong or expired code (Send a new code) | Account and auth | ec2 (wrong or expired code) | ec2 (Send a new code); ec3 (Change email (right code)); ec1 (Change (email)); hp1 (Need help? Help centre) |
| ec3 | Change email · done (back on a9 with a toast) | Account and auth | ec2 (Change email (right code, sends on the 6th digit)); ec2e (Change email (right code)) | a9 (toast closes, stays on Settings); ecm (system: notice sent to the old email) |
| ecm | Email to the OLD address · your email was changed (Not you? Secure account) | Emails and WhatsApp | system: sent to the old email after an email change; ec3 (system: notice sent to the old email) | ec4 (Not you? Secure account) |
| ec4 | Secure account · opened from the email to the old address (no sign-in needed) | Account and auth | ecm (Not you? Secure account); em8 (Not you? Secure my account) | a1 (Sign in); hp1 (Need help? Help centre) |
| b1s | Event page · full scroll: lineup, Good to know, More from organiser (max 4), More like this in Accra (max 6, one labelled Featured) (t127u) | Event page | b1 (scroll down: lineup, Good to know, related rows) | b1 (event card in More from Kasa / More like this / back to top / back); b10 (More from Kasa Collective: See all); sr1 (More like this in Accra: See all); s03 (Get tickets); b8 (Report this event); b3 (Share) |
| c1l | Create or edit event · Lineup and Good to know (from c1 and m0) (t127u) | Organiser create, manage, payouts | m0 (Lineup and Good to know) | m0 (Save / back) |
| c1m | Create event · runs over several days, with day passes (from c1 "Add more days") (t127u) | Organiser create, manage, payouts | c1 (Runs over several days?) | c1 (Save dates and passes / back) |
| s03m | Choose tickets · festival over 3 days: weekend pass or day passes (buyer) (t127u) | Checkout | b1 (Get tickets (event over several days)) | s04 (Continue); b1 (back); s07m (paid (weekend pass)) |
| qp1 | Share kit · short link and QR poster (from m0 Share and es4) (t127u) | Organiser create, manage, payouts | m0 (Share kit); es4 (Get QR poster) | m0 (back) |
| pl1 | Promoter links · sales per link (from m0) (t127u) | Organiser create, manage, payouts | m0 (Promoter links); pl2 (Create link / close) | pl2 (New promoter link); m0 (back) |
| pl2 | New promoter link · sheet (from pl1) (t127u) | Organiser create, manage, payouts | pl1 (New promoter link) | pl1 (Create link / close) |
| rp2 | Report an event · form from the footer (t127u F-08) | Help and public pages | footer link (no event to report from); d1 (footer Report an event) | d1 (Send report (toast: Report sent) / back) |
| ct2 | Contact us · message sent (t127u F-15) | Help and public pages | ct1 (Send message) | d1 (Back to events); hp1 (Help centre) |
| ph2e | Change phone · wrong WhatsApp code (t127u F-06) | Account and auth | ph2 (wrong code) | ph3 (Try again (code OK)); ph2 (Send a new code / back); hp1 (Need help? Help centre) |
| ph3e | Change phone · wrong email code (t127u F-06) | Account and auth | ph3 (wrong code) | ph4 (Try again (code OK)); ph3 (Send a new code / back); hp1 (Need help? Help centre) |
| tst1 | Toasts · short messages after an action (board reference, t127u F-15/F-17/F-20) | Board | board reference: toasts used by F-15, F-17, F-20 and admin queues | board only |
| pw1a | Add to Home Screen tip · Android Chrome (after first ticket) (t127u K-04) | Tickets | s06a (first ticket on Android) | s06a (Install / Not now / close) |
| s05g | Checkout · payment already open (no second charge, D-110) | Checkout | s05 (Resend prompt / Pay another way while the first prompt is still open) | s05 (OK, keep waiting / close); s06 (Check payment status (approved)); s05b (Check payment status (not approved)) |
| s05c | Checkout · still checking with MTN (D-110) | Checkout | s05 (prompt ended, no answer from MTN yet); s05b (Check payment status (MTN not sure yet)) | s06 (Check payment status (approved) / MTN confirms); s05b (Check payment status (not approved)); s06L (approved after the hold ended, tickets left); s06R (approved after the hold ended, sold out); b1h (Back to event (tickets stay held)); hp1 (Need help? Help centre) |
| s06L | Paid · MoMo approval came late, tickets left (D-110) | Checkout | s05c (approved after the hold ended, tickets left); tw2 (late MoMo approval, tickets left) | s07 (Open my ticket); w1 (Add to Apple Wallet) |
| s06R | Paid too late · sold out · ticket price refunded (D-110, D-122) | Checkout | s05c (approved after the hold ended, sold out); tw2 (late MoMo approval, sold out) | b6 (Join the waitlist); d1 (Find other events); hp1 (Need help? Help centre); em6 (system: refund email sent); wa19 (system: refund WhatsApp sent) |
| s04x | Checkout · organiser at their sales limit, not charged (D-121) | Checkout | s04 (Pay (organiser at their sales limit)) | b6 (Join the waitlist); b1 (Back to event) |
| em6 | Buyer email · late payment, ticket price refunded (D-110) | Emails and WhatsApp | s06R (system: refund email sent) | b6 (Join the waitlist) |
| em7 | Buyer email · charged twice, second charge refunded in full (D-162) | Emails and WhatsApp | system: a second successful charge on an order that is already paid (ticket price refunded, fees kept) | s07 (Open my ticket) |
| em8 | Security email · new passkey added (D-112) | Emails and WhatsApp | sx1p (system: security alert by email and WhatsApp); a4 (system: passkey added alert by email and WhatsApp) | ec4 (Not you? Secure my account) |
| wa19 | WhatsApp · late payment, ticket price refunded (D-110) | Emails and WhatsApp | s06R (system: refund WhatsApp sent) | b6 (Join the waitlist); d1 (Find other events) |
| a3v | Create account · check the phone number by WhatsApp code (D-111) | Account and auth | a3 (Create account (WhatsApp code sent)); a3e (Create account (WhatsApp code sent)); a3ve (Send a new code) | a4 (Verify and create account (right code)); a3 (Change number / back); hp1 (Need help? Help centre); a3ve (wrong code) |
| sx1p | Confirm it's you · before adding a passkey or password (D-112) | Account and auth | a9 (Password · Set one / Add a passkey (confirm it's you first)); a9r (Remove Google (confirm it's you first)) | pwd1 (Confirm (set a password)); a9 (Confirm (passkey added) / back); sx2 (wrong or expired code (same as sx2)); em8 (system: security alert by email and WhatsApp); hp1 (Need help? Help centre) |
| s07m | Live ticket · weekend pass, no Wallet backup (D-113) | Tickets | s03m (paid (weekend pass)) | t1 (Transfer); a6 (close) |
| t6 | Transfer cancelled · ticket back with you (D-114) | Tickets | t3 (Cancel transfer) | s07 (Open my ticket); a6 (close) |
| t7 | Ticket · transfer not claimed by the cut-off, back with you (D-114) | Tickets | t3 (not claimed by the cut-off (1 hour before)) | s07 (Show my QR); a6 (back); hp1 (Need help? Help centre) |
| pp0 | Keep or refund · from the public page, prove it's your ticket (B-04) | Tickets | ev4 (Keep or refund) | a1 (Sign in (then back to keep or refund)); fm1 (Find my tickets (then keep or refund from the ticket)); ev4 (back); hp1 (Need help? Help centre) |
| m0f | Manage event · free tickets running out (D-116) | Organiser create, manage, payouts | m0 (free event: free tickets running out); fp1 (Pay with MoMo (pack added, toast) / back) | fp1 (Add a pack); m8 (Guests); m10 (Hosts and gate staff); me1 (back) |
| fp1 | Add free tickets · pick a pack (D-116) | Organiser create, manage, payouts | m0f (Add a pack); s10f (Add a pack) | m0f (Pay with MoMo (pack added, toast) / back); hp1 (Need help? Help centre); s10f (Pay with MoMo (opened from the dashboard) / back) |
| m8g | Guests · add a guest-list ticket (D-115) | Organiser create, manage, payouts | m8 (Add a guest-list ticket) | m8 (Add guest and send ticket / close) |
| m4z | New coupon · 100% off makes a free ticket (D-115) | Organiser create, manage, payouts | m4 (100% off) | m3 (Create coupon); m4 (back) |
| m10r | Hosts and gate staff · what each role can do (D-117) | Organiser create, manage, payouts | m10 (See details) | m10 (back) |
| sc0 | Gate staff · personal link plus one-time code (D-120) | Gate scanner | m11 (gate staff opens their personal link) | sc1 (Open scanner (right code, gate pack downloads)) |
| ad14 | Admin · Automatic rules (D-124 to D-133, payout release D-145) + Pause all payouts | Admin (internal) | ad2 (Automatic rules) | ad2 (back arrow) |
| ad5f | Admin · new events flagged by the automatic check (D-128) | Admin (internal) | ad5 (New events flagged) | ad5 (Reports); ad2 (back arrow · or queue empty after Dismiss or Freeze) |
| s10f | Event dashboard · free event, free tickets running out (D-116) | Organiser create, manage, payouts | m0 (See dashboard (free event, 90+ of the free 100 used)); fp1 (Pay with MoMo (opened from the dashboard) / back) | fp1 (Add a pack); m8 (Guest list); m10 (Gate staff); b3 (Share event); m0 (back to Manage event) |
| rp1w | Refund progress · organiser, part of the refund waits for a My Ticket check (D-130) | Organiser create, manage, payouts | m0c (Refund progress (part waits for a My Ticket check)); oe2 (See refund progress (part waits for a My Ticket check)); db1 (See refunds) | m0c (back); rp1 (My Ticket approves the rest (system)); tk7 (buyers see "Refund in progress" (system)); db1 (you owe the rest (system, after My Ticket refunds it)) |
| ad7w | Admin · refund safety stop, the rest waits for the owner (D-130) | Admin (internal) | ad7 (Waiting for you / Refund safety stop row); ad15 (case detail (refunds after reports)) | ad7 (Refund the rest / Keep waiting / back arrow · or Open tab); ad2 (back arrow) |
| a9r | Settings · remove a way to sign in (confirm it's you next, D-112) | Account and auth | a9 (Google (Connected) · remove) | sx1p (Remove Google (confirm it's you first)); a9 (Keep it / close) |
| a3ve | Create account · wrong WhatsApp code (from a3v, D-111) | Account and auth | a3v (wrong code) | a4 (Try again (code OK)); a3 (Change number / back); a3v (Send a new code); hp1 (Need help? Help centre) |
| m8d | Guests · download the guest list (name, ticket type, check-in only, D-118) | Organiser create, manage, payouts | m8 (Download list) | m8 (close (after the download)) |
| tk7 | Ticket · event cancelled, refund in progress (refund safety stop, D-130) | Tickets | s07 (event cancelled, part of the refund waits for a My Ticket check); s07a (event cancelled, part of the refund waits for a My Ticket check (Android)); rp1w (buyers see "Refund in progress" (system)) | rc1 (See receipt); d1 (Find events); hp1 (Need help? Help centre); tk3 (refund sent (system)) |
| oe4 | Organiser email · payout sent, amount and reference (§3.2 #7, D-146) | Emails and WhatsApp | system: sent when an event's Transfer succeeds (72 hours after it ends, D-145/D-146), also on WhatsApp; me2 (payout sent (system email + WhatsApp)) | me2 (See payout details) |
| po3 | Payouts · Transfer failed, fix your payout account (D-146) | Organiser create, manage, payouts | me2 (Transfer failed (system)) | po1 (Change payout account); ct1 (Contact support); hp1 (Need help? Help centre); me2 (back) |
| db1 | Money owed · organiser debt notice after refunds (D-147, D-159) | Organiser create, manage, payouts | rp1w (you owe the rest (system, after My Ticket refunds it)); db2 (Why is this paused?); db3 (back) | db3 (Pay it back); rp1w (See refunds); hp1 (Need help? Help centre); s10 (back); oe5 (freeze warning (system, 4 days before)) |
| db2 | Event dashboard · sales paused because money is owed (D-147) | Organiser create, manage, payouts | s10 (sales paused: money owed (system)) | db3 (Pay it back); db1 (Why is this paused?); s10 (back) |
| db3 | Pay back money owed · MoMo prompt or payment link (D-147) | Organiser create, manage, payouts | db1 (Pay it back); db2 (Pay it back); oe5 (Pay it back) | s10 (Pay (sales reopen once Paystack confirms)); hp1 (Need help? Help centre); db1 (back) |
| oe5 | Organiser email · account freezes in 4 days if money owed isn't paid (D-147) | Emails and WhatsApp | system: 4 days before the 14-day freeze date of an unpaid debt (D-147), also on WhatsApp; db1 (freeze warning (system, 4 days before)) | db3 (Pay it back); ct1 (Contact support) |
| ad15 | Admin · money owed by organisers (debts list, D-147, D-159) | Admin (internal) | ad2 (Money owed) | ad2 (back arrow); ad7w (case detail (refunds after reports)) |
| o1-dt | Desktop · First visit · pick your city (one step, skippable) · Continue goes to Discover (d1) | Buyer discovery | system: first visit | d1 (Skip / Continue to events) |
| d1-dt | Desktop · Discover · full page, header to footer (signed out) | Buyer discovery | o1 (Skip / Continue to events); sk1 (loaded); b12 (Show events); sr2 (try city / date chip); es3 (Browse Accra / next weekend); ev3 (Find other events / Browse events / Find other events / close); ev6 (Browse events); ev1 (Browse events / Find other events / close); ev2 (Browse events / Find other events / close); s06R (Find other events); wa19 (Find other events); es1 (Find events); cx3 (Find events); tk2 (Find events); tk3 (Find events); tk4 (Find events); tk7 (Find events); es2 (Find events); a11 (Discover); lg1 (back arrow); lg2 (back arrow); lg3 (back arrow); em1 (Find other events); pp2 (Find other events); fq1 (back); ck1 (back arrow); rp2 (Send report (toast: Report sent) / back); ct2 (Back to events) | sk1 (slow load); nw1 (no connection); b12 (filter button); sr1 (type search); es3 (city has no events); b11 (category chip / category chip (Concert, Church, Party, Conference)); b1 (event card); b10 (host name); c1 (Sell tickets); fm1 (footer: Find my tickets); lg1 (footer: Terms); lg2 (footer: Privacy); lg3 (footer: Refund policy); a1 (Sign in); pr1 (See pricing / footer Pricing); fq1 (footer FAQs); ct1 (footer Contact us); ck1 (footer Cookies); gs1 (footer Gate scanner); rp2 (footer Report an event); da1 (footer Delete my data (sign in first if needed)); b1 (Featured event card) |
| b10-dt | Desktop · Host profile · upcoming and past (no Follow at launch) | Buyer discovery | d1 (host name); b1 (host card); ev2 (More from host / More from Kasa Collective: See all); b5 (More from Kasa Collective: See all); ev1 (More from Kasa Collective: See all); ev3 (More from Kasa Collective: See all); b1s (More from Kasa Collective: See all); b1h (host card) | b1 (event row); b8 (··· Report or block organiser) |
| b11-dt | Desktop · Category page · Music in Accra, with filters | Buyer discovery | d1 (category chip / category chip (Concert, Church, Party, Conference)) | b12 (Filters); b1 (event row) |
| b12-dt | Desktop · Filters sheet · opened from the Discover search bar (d1) or a category page | Buyer discovery | d1 (filter button); b11 (Filters) | d1 (Show events) |
| sr1-dt | Desktop · Search results · all-in prices with decimals | Buyer discovery | d1 (type search); b5 (More like this in Accra: See all); ev1 (More like this in Accra: See all); ev2 (More like this in Accra: See all); ev3 (More like this in Accra: See all); b1s (More like this in Accra: See all) | sr2 (0 results); b1 (result) |
| sr2-dt | Desktop · Search · no results (try another city or date) | Buyer discovery | sr1 (0 results) | d1 (try city / date chip) |
| es3-dt | Desktop · Empty · city with no events | Buyer discovery | d1 (city has no events) | d1 (Browse Accra / next weekend); a6 (account icon (signed in) or sign-in sheet a1) |
| nw1-dt | Desktop · Offline banner · Discover (cached) | Buyer discovery | d1 (no connection) | a6 (My tickets / account icon (signed in) or sign-in sheet a1); b1 (cached event row) |
| sk1-dt | Desktop · Loading skeleton · Discover | Buyer discovery | system: slow load; d1 (slow load) | d1 (loaded); a6 (account icon (signed in) or sign-in sheet a1) |
| a1-dt | Desktop · Sign-in sheet · one sheet for buyers and organisers | Account and auth | d1 (Sign in); a12 (Continue with Google); fm3 (Save to an account); cx1 (Use a different email); a2 (Change email); a2w (Change number / back); a2l (Cancel, it wasn't me); ec4 (Sign in); pp0 (Sign in (then back to keep or refund)) | a2 (Email me a code); a2b (More options); lg1 (Terms); lg2 (Privacy); a3 (Continue with Google (new account)); a5 (Continue with Google (returning, or back to where they were) · only when sign-in started from the avatar menu); a2w (Use WhatsApp instead); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a2-dt | Desktop · Email code · 6 digits, no password needed | Account and auth | a12 (Continue as email (code)); a1 (Email me a code); em4 (type the code); cx1 (Send a new code); a2b (Forgot password or don't have one? Use an email code); a2w (Use email instead) | em4 (code email); a3 (new account); a5 (returning user · only when sign-in started from the avatar menu); cx1 (wrong code); a1 (Change email); a2l (Sign in button in the email, opened in another browser); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a2b-dt | Desktop · More options · password or passkey | Account and auth | a1 (More options) | a5 (Sign in (password) / Use a passkey (only when the device can) · only when sign-in started from the avatar menu); a2 (Forgot password or don't have one? Use an email code); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a3-dt | Desktop · Profile step · new account, phone number required | Account and auth | a2 (new account); a3e (fix); a1 (Continue with Google (new account)); a2w (new account); a3v (Change number / back); a3ve (Change number / back) | a3e (phone missing); a3v (Create account (WhatsApp code sent)) |
| a3e-dt | Desktop · Profile step · error, phone missing | Account and auth | a3 (phone missing) | a3 (fix); a3v (Create account (WhatsApp code sent)) |
| a4-dt | Desktop · Passkey offer · after first sign-in | Account and auth | a3v (Verify and create account (right code)); a3ve (Try again (code OK)) | a5 (Done / Not now / Add a passkey (no code: signed in less than 10 minutes ago)); em8 (system: passkey added alert by email and WhatsApp) |
| a5-dt | Desktop · Account menu · signed in | Account and auth | a2 (returning user · only when sign-in started from the avatar menu); a4 (Done / Not now / Add a passkey (no code: signed in less than 10 minutes ago)); a2b (Sign in (password) / Use a passkey (only when the device can) · only when sign-in started from the avatar menu); a1 (Continue with Google (returning, or back to where they were) · only when sign-in started from the avatar menu); a2w (returning user · only when sign-in started from the avatar menu); a2l (Sign in here · only when sign-in started from the avatar menu); a10 (Cancel); hp1 (back (to the page that opened Help)) | a6 (My tickets); a8 (Saved events); a7 (Receipts); me1 (Sell tickets (has events)); s16 (Sell tickets (no events)); a9 (Settings); a10 (Log out); hp1 (Help and WhatsApp) |
| a8-dt | Desktop · Saved events | Account and auth | b1 (Save toggles in place · toast "See saved" opens Saved); b1h (Save toggles in place · toast "See saved" opens Saved); a5 (Saved events); a1 (signed in · back to Saved (Save needed sign-in)); a2 (signed in · back to Saved (Save needed sign-in)); a2b (signed in · back to Saved (Save needed sign-in)); a2l (signed in · back to Saved (Save needed sign-in)); a2w (signed in · back to Saved (Save needed sign-in)) | es2 (none saved); b1 (event) |
| a9-dt | Desktop · Settings · profile, sign-in methods, reminders | Account and auth | a5 (Settings); bo1 (back / Unblock); fb1 (Send); nm1 (Save); pwd1 (Save password); ph4 (toast closes, stays on Settings); ap1 (System / Light / Dark (saved, sheet closes)); ec1 (back); ec1e (back); ec3 (toast closes, stays on Settings); sx1p (Confirm (passkey added) / back); a9r (Keep it / close); oe1 (Email settings (Daily sales email toggle)) | da1 (Delete account); a10 (Log out); bo1 (Blocked organisers); fb1 (Send feedback); nm1 (Name); ph1 (Phone); ap1 (Appearance); sx1e (Email (confirm it's you first)); sx1p (Password · Set one / Add a passkey (confirm it's you first)); a9r (Google (Connected) · remove) |
| a10-dt | Desktop · Log out · confirmation | Account and auth | a5 (Log out); a9 (Log out) | a11 (Log out); a5 (Cancel) |
| a11-dt | Desktop · Signed out · back to Discover | Account and auth | a10 (Log out); sx1 (Confirm (delete account)) | d1 (Discover) |
| es2-dt | Desktop · Empty · Saved (none) | Account and auth | a8 (none saved) | d1 (Find events) |
| da1-dt | Desktop · Delete account · confirmation (from a9) | Account and auth | a9 (Delete account); d1 (footer Delete my data (sign in first if needed)) | sx1 (Delete account (confirm it's you first)) |
| bo1-dt | Desktop · Blocked organisers (from a9) | Account and auth | a9 (Blocked organisers) | a9 (back / Unblock) |
| fb1-dt | Desktop · Send feedback (from a9) | Account and auth | tk4 (Rate this event (feedback form)); a9 (Send feedback) | a9 (Send) |
| nm1-dt | Desktop · Account · edit name | Account and auth | a9 (Name) | a9 (Save); hp1 (Need help? Help centre) |
| pwd1-dt | Desktop · Account · set a password | Account and auth | sx1p (Confirm (set a password)) | a9 (Save password); hp1 (Need help? Help centre) |
| ph1-dt | Desktop · Change phone · new number (from a9) | Account and auth | a9 (Phone) | ph2 (Send WhatsApp code); hp1 (Need help? Help centre) |
| ph2-dt | Desktop · Change phone · WhatsApp code to the new number | Account and auth | ph1 (Send WhatsApp code); ph2e (Send a new code / back) | ph3 (Continue (code OK)); hp1 (Need help? Help centre); ph2e (wrong code) |
| ph3-dt | Desktop · Change phone · email code (second check) | Account and auth | ph2 (Continue (code OK)); ph2e (Try again (code OK)); ph3e (Send a new code / back) | ph4 (Change number (email code OK)); hp1 (Need help? Help centre); ph3e (wrong code) |
| ph4-dt | Desktop · Change phone · done (back on a9 with a toast) | Account and auth | ph3 (Change number (email code OK)); ph3e (Try again (code OK)) | a9 (toast closes, stays on Settings) |
| ap1-dt | Desktop · Appearance picker · System / Light / Dark (from a9) | Account and auth | a9 (Appearance) | a9 (System / Light / Dark (saved, sheet closes)) |
| cx1-dt | Desktop · Sign-in code wrong (a2) | Account and auth | a2 (wrong code); a2w (wrong code) | a2 (Send a new code); a1 (Use a different email); hp1 (Need help? Help centre) |
| a2w-dt | Desktop · Sign in with a WhatsApp code (from a1 · Use WhatsApp instead) | Account and auth | a1 (Use WhatsApp instead) | a3 (new account); a5 (returning user · only when sign-in started from the avatar menu); cx1 (wrong code); a2 (Use email instead); a1 (Change number / back); hp1 (Need help? Help centre); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| a2l-dt | Desktop · Sign-in link opened in another browser (from the a2 email) | Account and auth | a2 (Sign in button in the email, opened in another browser) | a5 (Sign in here · only when sign-in started from the avatar menu); a1 (Cancel, it wasn't me); hp1 (Need help? Help centre); b1 (signed in · back to the event they were on); s03 (signed in · back to checkout (tickets still held)); a8 (signed in · back to Saved (Save needed sign-in)) |
| sx1e-dt | Desktop · Confirm it's you · email change (sx1 dialog over a9, code to the current email) | Account and auth | a9 (Email (confirm it's you first)) | ec1 (Confirm (email change)); sx2 (wrong or expired code (same as sx2)) |
| ec1-dt | Desktop · Change email · new address (after Confirm it's you) | Account and auth | sx1e (Confirm (email change)); sx2 (Confirm (right code, email change)); ec1e (edit the email); ec2 (Change (email)); ec2e (Change (email)) | ec2 (Send code); ec1e (email already used by another account); a9 (back); hp1 (Need help? Help centre) |
| ec1e-dt | Desktop · Change email · already used by another account | Account and auth | ec1 (email already used by another account) | ec1 (edit the email); ec2 (Send code (with a different email)); a9 (back); hp1 (Need help? Help centre) |
| ec2-dt | Desktop · Change email · 6-digit code sent to the new email | Account and auth | ec1 (Send code); ec1e (Send code (with a different email)); ec2e (Send a new code) | ec3 (Change email (right code, sends on the 6th digit)); ec2e (wrong or expired code); ec1 (Change (email)); hp1 (Need help? Help centre) |
| ec2e-dt | Desktop · Change email · wrong or expired code (Send a new code) | Account and auth | ec2 (wrong or expired code) | ec2 (Send a new code); ec3 (Change email (right code)); ec1 (Change (email)); hp1 (Need help? Help centre) |
| ec3-dt | Desktop · Change email · done (back on a9 with a toast) | Account and auth | ec2 (Change email (right code, sends on the 6th digit)); ec2e (Change email (right code)) | a9 (toast closes, stays on Settings); ecm (system: notice sent to the old email) |
| ec4-dt | Desktop · Secure account · opened from the email to the old address (no sign-in needed) | Account and auth | ecm (Not you? Secure account); em8 (Not you? Secure my account) | a1 (Sign in); hp1 (Need help? Help centre) |
| ph2e-dt | Desktop · Change phone · wrong WhatsApp code (t127u F-06) | Account and auth | ph2 (wrong code) | ph3 (Try again (code OK)); ph2 (Send a new code / back); hp1 (Need help? Help centre) |
| ph3e-dt | Desktop · Change phone · wrong email code (t127u F-06) | Account and auth | ph3 (wrong code) | ph4 (Try again (code OK)); ph3 (Send a new code / back); hp1 (Need help? Help centre) |
| a3v-dt | Desktop · Create account · check the phone number by WhatsApp code (D-111) | Account and auth | a3 (Create account (WhatsApp code sent)); a3e (Create account (WhatsApp code sent)); a3ve (Send a new code) | a4 (Verify and create account (right code)); a3 (Change number / back); hp1 (Need help? Help centre); a3ve (wrong code) |
| sx1p-dt | Desktop · Confirm it's you · before adding a passkey or password (D-112) | Account and auth | a9 (Password · Set one / Add a passkey (confirm it's you first)); a9r (Remove Google (confirm it's you first)) | pwd1 (Confirm (set a password)); a9 (Confirm (passkey added) / back); sx2 (wrong or expired code (same as sx2)); em8 (system: security alert by email and WhatsApp); hp1 (Need help? Help centre) |
| a9r-dt | Desktop · Settings · remove a way to sign in (confirm it's you next, D-112) | Account and auth | a9 (Google (Connected) · remove) | sx1p (Remove Google (confirm it's you first)); a9 (Keep it / close) |
| a3ve-dt | Desktop · Create account · wrong WhatsApp code (from a3v, D-111) | Account and auth | a3v (wrong code) | a4 (Try again (code OK)); a3 (Change number / back); a3v (Send a new code); hp1 (Need help? Help centre) |
| a6-dt | Desktop · My tickets · Upcoming | Tickets | nw1 (My tickets / account icon (signed in) or sign-in sheet a1); es3 (account icon (signed in) or sign-in sheet a1); ev6 (account icon (signed in) or sign-in sheet a1); sk1 (account icon (signed in) or sign-in sheet a1); sk3 (loaded); b7 (Confirm cancel / Keep my ticket); t5 (same screen, updated); s07 (back (signed in)); s07a (back (signed in)); s07m (close); t6 (close); t7 (back); a5 (My tickets) | sk3 (slow load); es1 (no tickets); s07 (Open ticket); mt1 (order with 2+ tickets); mt2 (Crew of 4 order); b7 (free ticket: cancel); fm1 (Missing a ticket?); a7 (Past tab); s07a (Open ticket (Android)) |
| a7-dt | Desktop · My tickets · Past, with receipts | Tickets | a6 (Past tab); rc1 (back); a5 (Receipts) | lg3 (refund line); rc1 (Receipt) |
| b7-dt | Desktop · Cancel registration · free event, confirm | Tickets | a6 (free ticket: cancel) | a6 (Confirm cancel / Keep my ticket); b2 (Add to calendar); b3 (Share) |
| w1-dt | Desktop · Add to Apple Wallet · iPhone · backup pass explainer (from ticket s07 or s06) | Tickets | s06 (Add to Apple Wallet (iPhone)); s06L (Add to Apple Wallet); s07 (Add to Apple Wallet (iPhone)) | w2 (Add to Apple Wallet) |
| t1-dt | Desktop · Transfer · enter friend's email or phone (from s07 Transfer) | Tickets | mt1 (Send ticket 2 to a friend); mt2 (Send); s07 (Transfer); t2 (Cancel); s07a (Transfer); s07m (Transfer) | t2 (Continue) |
| t2-dt | Desktop · Transfer · confirm | Tickets | t1 (Continue) | t3 (Transfer ticket); t1 (Cancel) |
| t3-dt | Desktop · Transfer · sent | Tickets | t2 (Transfer ticket) | t5 (Back to my tickets); t4 (friend gets email); tk2 (sender later opens the sent ticket); t6 (Cancel transfer); t7 (not claimed by the cut-off (1 hour before)) |
| t4-dt | Desktop · Recipient · claim a transferred ticket (link from email) | Tickets | t3 (friend gets email) | t4b (Claim ticket) |
| t5-dt | Desktop · My tickets · sender after transfer (transferred state) | Tickets | t3 (Back to my tickets) | a6 (same screen, updated) |
| s07-dt | Desktop · Live ticket · rotating QR · iPhone (Android: s07a) | Tickets | b2 (close (opened from the ticket)); b3 (close (opened from the ticket)); s06 (Open my ticket); a12 (Not now); s06L (Open my ticket); em7 (Open my ticket); a6 (Open ticket); s08 (Open my live ticket); fm3 (Open ticket); em3 (Open my live ticket); t4b (code OK); tk1 (Show my QR); tk5 (ticket card); tk6 (Try again / Show backup code); t6 (Open my ticket); t7 (Show my QR); pp3 (Open my ticket); wa10 (Open my tickets); wa13 (Open my tickets); wa15 (Open my tickets) | t1 (Transfer); w1 (Add to Apple Wallet (iPhone)); b2 (calendar); tk1 (sending closed (2 h before doors)); tk3 (refunded or event cancelled); tk4 (event ended); tk6 (never opened, no signal); fm1 (back (guest, opened from Find my tickets)); a6 (back (signed in)); tk7 (event cancelled, part of the refund waits for a My Ticket check) |
| es1-dt | Desktop · Empty · My tickets (none yet) | Tickets | a6 (no tickets) | d1 (Find events); fm1 (Find my tickets) |
| fm1-dt | Desktop · Find my tickets · enter email or phone | Tickets | d1 (footer: Find my tickets); ev6 (Find my tickets); es1 (Find my tickets); a6 (Missing a ticket?); fm4 (Try another); fm2 (Use a different email); cx2 (Use a different email); s07 (back (guest, opened from Find my tickets)); s07a (back (guest, opened from Find my tickets)); pp0 (Find my tickets (then keep or refund from the ticket)); wa10 (find later by phone number) | fm2 (Send code) |
| fm2-dt | Desktop · Find my tickets · enter code | Tickets | fm1 (Send code); cx2 (Send a new code) | fm3 (code OK / Verify (code OK)); fm4 (sent (same answer whether or not tickets exist, S31)); fm1 (Use a different email); cx2 (code expired) |
| fm3-dt | Desktop · Find my tickets · tickets found | Tickets | fm2 (code OK / Verify (code OK)) | s07 (Open ticket); a1 (Save to an account); s07a (Open ticket (Android)) |
| fm4-dt | Desktop · Find my tickets · same answer whether or not tickets exist | Tickets | fm2 (sent (same answer whether or not tickets exist, S31)); hp1 (back (opened from fm4)) | fm1 (Try another); hp1 (Contact support) |
| sk3-dt | Desktop · Loading skeleton · My tickets | Tickets | system: slow load; a6 (slow load) | a6 (loaded) |
| mt1-dt | Desktop · Multi-ticket · one QR per person (2 × GA), swipe | Tickets | a6 (order with 2+ tickets); cx3 (Open my tickets) | t1 (Send ticket 2 to a friend); tk5 (some tickets sent or refunded) |
| mt2-dt | Desktop · Multi-ticket · Crew of 4, send each friend their own | Tickets | a6 (Crew of 4 order) | t1 (Send) |
| pp1-dt | Desktop · Date changed · buyer chooses keep or refund | Tickets | em5 (Keep my ticket / Get ticket price back) | pp3 (keep (default if no answer)); pp2 (refund, within 14 days) |
| pp2-dt | Desktop · Date changed · refund requested | Tickets | pp1 (refund, within 14 days) | d1 (Find other events); rc1 (See receipt) |
| pp3-dt | Desktop · Date changed · ticket kept | Tickets | b2 (close (opened from pp3)); pp1 (keep (default if no answer)) | s07 (Open my ticket); b2 (Add new date to calendar); s07a (Open my ticket (Android)) |
| rc1-dt | Desktop · Receipt detail (from a7) | Tickets | a7 (Receipt); tk3 (See receipt); tk7 (See receipt); pp2 (See receipt) | a7 (back) |
| t4b-dt | Desktop · Recipient · enter the email code to claim (from t4) | Tickets | t4 (Claim ticket) | s07 (code OK); cx3 (claim link used or expired); s07a (code OK (Android)) |
| cx2-dt | Desktop · Find my tickets · code expired (fm2) | Tickets | fm2 (code expired) | fm2 (Send a new code); fm1 (Use a different email); hp1 (Need help? Help centre) |
| cx3-dt | Desktop · Claim code already used or expired (t4b) | Tickets | t4b (claim link used or expired) | mt1 (Open my tickets); d1 (Find events) |
| tk1-dt | Desktop · Ticket · sending closed (s07) | Tickets | s07 (sending closed (2 h before doors)); s07a (sending closed (2 h before doors)) | s07 (Show my QR); hp1 (Need help? Help centre); s07a (Show my QR (Android)) |
| tk2-dt | Desktop · Ticket · sent to someone else (s07) | Tickets | t3 (sender later opens the sent ticket); tk5 (sent ticket card) | d1 (Find events); hp1 (Need help? Help centre) |
| tk3-dt | Desktop · Ticket · refunded or event cancelled (s07) | Tickets | s07 (refunded or event cancelled); tk5 (refunded ticket card); s07a (refunded or event cancelled); tk7 (refund sent (system)) | rc1 (See receipt); d1 (Find events); hp1 (Need help? Help centre) |
| tk4-dt | Desktop · Ticket · event ended (s07) | Tickets | s07 (event ended); s07a (event ended) | fb1 (Rate this event (feedback form)); d1 (Find events); hp1 (Need help? Help centre) |
| tk5-dt | Desktop · My tickets · mixed states (mt1) | Tickets | mt1 (some tickets sent or refunded) | s07 (ticket card); tk2 (sent ticket card); tk3 (refunded ticket card); s07a (ticket card (Android)) |
| tk6-dt | Desktop · Ticket · open once with signal (offline, never opened) | Tickets | s07 (never opened, no signal); s07a (never opened, no signal) | s07 (Try again / Show backup code); hp1 (Need help? Help centre); s07a (Try again / Show backup code (Android)) |
| s07m-dt | Desktop · Live ticket · weekend pass, no Wallet backup (D-113) | Tickets | s03m (paid (weekend pass)) | t1 (Transfer); a6 (close) |
| t6-dt | Desktop · Transfer cancelled · ticket back with you (D-114) | Tickets | t3 (Cancel transfer) | s07 (Open my ticket); a6 (close) |
| t7-dt | Desktop · Ticket · transfer not claimed by the cut-off, back with you (D-114) | Tickets | t3 (not claimed by the cut-off (1 hour before)) | s07 (Show my QR); a6 (back); hp1 (Need help? Help centre) |
| pp0-dt | Desktop · Keep or refund · from the public page, prove it's your ticket (B-04) | Tickets | ev4 (Keep or refund) | a1 (Sign in (then back to keep or refund)); fm1 (Find my tickets (then keep or refund from the ticket)); ev4 (back); hp1 (Need help? Help centre) |
| tk7-dt | Desktop · Ticket · event cancelled, refund in progress (refund safety stop, D-130) | Tickets | s07 (event cancelled, part of the refund waits for a My Ticket check); s07a (event cancelled, part of the refund waits for a My Ticket check (Android)); rp1w (buyers see "Refund in progress" (system)) | rc1 (See receipt); d1 (Find events); hp1 (Need help? Help centre); tk3 (refund sent (system)) |
| a12-dt | Desktop · After paying as a guest · save tickets to an account | Checkout | s06 (guest buyer); s06a (guest buyer) | a2 (Continue as email (code)); a1 (Continue with Google); s07 (Not now); s07a (Not now (Android)) |
| s03-dt | Desktop · Choose tickets · sheet step 1 (squad tier) | Checkout | b1 (Get tickets); ev4 (Get tickets); ev5 (Get tickets); b1s (Get tickets); b1h (Get tickets); tw2 (Start again); s04 (back); a1 (signed in · back to checkout (tickets still held)); a2 (signed in · back to checkout (tickets still held)); a2b (signed in · back to checkout (tickets still held)); a2l (signed in · back to checkout (tickets still held)); a2w (signed in · back to checkout (tickets still held)) | s04 (Continue) |
| s04-dt | Desktop · Checkout · sheet step 2 (MoMo first, guest) | Checkout | b1h (Continue (held tickets)); s03 (Continue); nw2 (Try again); wo1 (Pay now); s05 (Pay another way); s04c (Use coupon); s04d (Pay without a coupon); tw1 (Add 5 minutes / Keep going); s03m (Continue); wa9 (Pay by link instead); wa12 (Pay by link); wa11 (Pay by link (separate link message)) | s04b (Pay by card); s05 (Pay with MoMo); nw2 (connection lost); s04c (Have a coupon? Add); tw1 (2 minutes left on the hold); s03 (back); b1h (close (tickets stay held until the timer ends)); s04x (Pay (organiser at their sales limit)) |
| s04b-dt | Desktop · Pay by card · Paystack secure popup | Checkout | s04 (Pay by card); s05b (Pay by card instead) | s06 (paid); s06a (paid (Android)) |
| s05-dt | Desktop · Payment pending · approve on phone | Checkout | s04 (Pay with MoMo); s05b (Try again); nw2 (Check payment status); s05g (OK, keep waiting / close) | s06 (approved); s05b (not approved); nw2 (connection lost); s04 (Pay another way); s06a (approved (Android)); s05g (Resend prompt / Pay another way while the first prompt is still open); s05c (prompt ended, no answer from MTN yet) |
| s05b-dt | Desktop · Payment not approved · error state | Checkout | s05 (not approved); s05g (Check payment status (not approved)); s05c (Check payment status (not approved)) | s05 (Try again); s04b (Pay by card instead); s05c (Check payment status (MTN not sure yet)); s06 (Check payment status (approved after all)) |
| s06-dt | Desktop · Payment confirmed · iPhone (Android: s06a) | Checkout | s05 (approved); s04b (paid); s05g (Check payment status (approved)); s05b (Check payment status (approved after all)); s05c (Check payment status (approved) / MTN confirms); pw1 (Not now / done) | a12 (guest buyer); s07 (Open my ticket); w1 (Add to Apple Wallet (iPhone)); pw1 (first ticket on iPhone); s08 (email sent) |
| wo1-dt | Desktop · Waitlist offer · pay within 1 hour (countdown) | Checkout | em2 (Pay); wo3 (Pay now) | s04 (Pay now); wo2 (1 hour passes) |
| wo2-dt | Desktop · Waitlist offer · expired | Checkout | wo1 (1 hour passes) | b1 (Back to event / Leave waitlist) |
| nw2-dt | Desktop · Network error · checkout retry | Checkout | s04 (connection lost); s05 (connection lost) | s04 (Try again); s05 (Check payment status) |
| s04c-dt | Desktop · Checkout · coupon sheet, applied (from s04 "Have a coupon?") | Checkout | s04 (Have a coupon? Add); s04d (Try another code) | s04 (Use coupon); s04d (code not accepted) |
| s04d-dt | Desktop · Checkout · coupon not accepted (wrong, expired, used up) | Checkout | s04c (code not accepted) | s04 (Pay without a coupon); s04c (Try another code) |
| tw1-dt | Desktop · Hold ending soon · 2 minutes left (over s04, extend once) | Checkout | s04 (2 minutes left on the hold) | s04 (Add 5 minutes / Keep going); tw2 (hold ended) |
| tw2-dt | Desktop · Hold ended · start again | Checkout | tw1 (hold ended) | s03 (Start again); b1 (Back to event); s06L (late MoMo approval, tickets left); s06R (late MoMo approval, sold out) |
| s03m-dt | Desktop · Choose tickets · festival over 3 days: weekend pass or day passes (buyer) (t127u) | Checkout | b1 (Get tickets (event over several days)) | s04 (Continue); b1 (back); s07m (paid (weekend pass)) |
| s05g-dt | Desktop · Checkout · payment already open (no second charge, D-110) | Checkout | s05 (Resend prompt / Pay another way while the first prompt is still open) | s05 (OK, keep waiting / close); s06 (Check payment status (approved)); s05b (Check payment status (not approved)) |
| s05c-dt | Desktop · Checkout · still checking with MTN (D-110) | Checkout | s05 (prompt ended, no answer from MTN yet); s05b (Check payment status (MTN not sure yet)) | s06 (Check payment status (approved) / MTN confirms); s05b (Check payment status (not approved)); s06L (approved after the hold ended, tickets left); s06R (approved after the hold ended, sold out); b1h (Back to event (tickets stay held)); hp1 (Need help? Help centre) |
| s06L-dt | Desktop · Paid · MoMo approval came late, tickets left (D-110) | Checkout | s05c (approved after the hold ended, tickets left); tw2 (late MoMo approval, tickets left) | s07 (Open my ticket); w1 (Add to Apple Wallet) |
| s06R-dt | Desktop · Paid too late · sold out · ticket price refunded (D-110, D-122) | Checkout | s05c (approved after the hold ended, sold out); tw2 (late MoMo approval, sold out) | b6 (Join the waitlist); d1 (Find other events); hp1 (Need help? Help centre); em6 (system: refund email sent); wa19 (system: refund WhatsApp sent) |
| s04x-dt | Desktop · Checkout · organiser at their sales limit, not charged (D-121) | Checkout | s04 (Pay (organiser at their sales limit)) | b6 (Join the waitlist); b1 (Back to event) |
| c1-dt | Desktop · Create event · full length (start + end, rich description) | Organiser create, manage, payouts | d1 (Sell tickets); s16 (New free event); s18 (verified: create paid event); me1 (+ new / Edit draft / add new event); m0 (Edit); m13 (Edit / Duplicate); m0c (Duplicate as a new event); c1m (Save dates and passes / back); pr1 (Sell tickets); gs1 (Sell tickets) | s11 (free event with 100+ guests); m0 (Publish); me1 (Save draft); c1m (Runs over several days?) |
| m0-dt | Desktop · Manage event · hub (organiser), full length | Organiser create, manage, payouts | s11 (Pay / publish); c1 (Publish); me1 (event row); m15 (Save); m16 (Save); m18 (Save); md1 (Move date and tell buyers); m1 (back to Manage event / Done); m3 (back to Manage event); m8 (back to Manage event); m10 (back to Manage event); s10 (back to Manage event); qp1 (back); pl1 (back); c1l (Save / back); s10f (back to Manage event); s12 (close (organiser)); m10 (Done); wm1 (Save); fe4 (back to Manage event) | s10 (dashboard / See dashboard); b3 (Share); c1 (Edit); s12 (Scan); m1 (Tickets); m3 (Coupons); m8 (Guests); m10 (Hosts and gate staff); m15 (Visibility); m16 (Getting in); m18 (Ticket QR and Wallet); m13 (··· actions); qp1 (Share kit); pl1 (Promoter links); c1l (Lineup and Good to know); m0f (free event: free tickets running out); s10f (See dashboard (free event, 90+ of the free 100 used)); wm1 (WhatsApp sales); fe4 (Featured) |
| m1-dt | Desktop · Ticket types · sales periods (reorder later) | Organiser create, manage, payouts | m0 (Tickets); m2 (Save) | m2 (ticket type); m0 (back to Manage event / Done) |
| m2-dt | Desktop · Ticket type · edit with its own sales period | Organiser create, manage, payouts | m1 (ticket type) | m1 (Save) |
| m3-dt | Desktop · Coupons · list | Organiser create, manage, payouts | m0 (Coupons); m4 (Create); m5 (back / Invalidate); m4z (Create coupon) | m4 (Create / add coupon); m5 (coupon); m0 (back to Manage event) |
| m4-dt | Desktop · Create coupon · code, % or GH¢, limit, expiry | Organiser create, manage, payouts | m3 (Create / add coupon); m4z (back) | m3 (Create); m4z (100% off) |
| m5-dt | Desktop · Coupon detail · redemptions + invalidate | Organiser create, manage, payouts | m3 (coupon) | m3 (back / Invalidate) |
| m8-dt | Desktop · Guest list · search, sort, check in, not going | Organiser create, manage, payouts | s10 (Guest list); m0 (Guests); m9 (Check in); m0f (Guests); m8g (Add guest and send ticket / close); s10f (Guest list); m8d (close (after the download)) | m9 (guest / ⋯ More); m0 (back to Manage event); s12 (scan); m8g (Add a guest-list ticket); m8d (Download list) |
| m9-dt | Desktop · Guest detail · manual check-in | Organiser create, manage, payouts | m8 (guest / ⋯ More) | m8 (Check in) |
| m10-dt | Desktop · Hosts and gate staff · roles, remove, unlock a scanner | Organiser create, manage, payouts | s10 (Gate staff); m0 (Hosts and gate staff); m11 (back); sx1 (Confirm (co-host or gate staff added)); m0f (Hosts and gate staff); m10r (back); s10f (Gate staff); sc7 (Wait (unlocks itself after 5 min)) | m11 (Add a person); m0 (back to Manage event); m10r (See details); sc7 (Unlock a locked scanner); m0 (Done) |
| m11-dt | Desktop · Add a host · by email or phone, pick a role | Organiser create, manage, payouts | m10 (Add a person) | sx1 (Send invite (confirm it's you first)); m10 (back); sc0 (gate staff opens their personal link) |
| m13-dt | Desktop · Event actions · edit, move date, duplicate, cancel | Organiser create, manage, payouts | m0 (··· actions); md2 (Back to Manage event / back arrow) | c1 (Edit / Duplicate); m14 (Cancel event); md1 (Move to a new date); md2 (Move to a new date (no changes left)) |
| m14-dt | Desktop · Cancel event · how refunds work + strong confirm | Organiser create, manage, payouts | m13 (Cancel event); md2 (Cancel event) | oe2 (confirmation email); em1 (buyer refund emails); sx1 (Cancel event (confirm it's you first)) |
| m15-dt | Desktop · Visibility and capacity | Organiser create, manage, payouts | m0 (Visibility) | m0 (Save) |
| m16-dt | Desktop · Getting in · location instructions | Organiser create, manage, payouts | m0 (Getting in) | m0 (Save) |
| m18-dt | Desktop · Ticket QR and Wallet · organiser event setting (from m0) | Organiser create, manage, payouts | m0 (Ticket QR and Wallet) | m0 (Save) |
| s16-dt | Desktop · Signed in · free events now, paid needs Get paid | Organiser create, manage, payouts | a5 (Sell tickets (no events)) | c1 (New free event); s17 (Set up Get paid) |
| s17-dt | Desktop · Get paid setup · saves a Paystack Transfer recipient (no subaccount, D-144) | Organiser create, manage, payouts | s16 (Set up Get paid); gp1 (Upload Ghana Card again) | s18 (Submit); ad3 (Get paid submitted (staff queue)) |
| s18-dt | Desktop · Get paid status · pending → verified | Organiser create, manage, payouts | s17 (Submit); gp1 (Send for checking) | gp1 (rejected); c1 (verified: create paid event) |
| s10-dt | Desktop · Event dashboard · held payouts | Organiser create, manage, payouts | m0 (dashboard / See dashboard); oe1 (Open dashboard); sp2 (back); rp1 (back to dashboard); lr2 (Back to dashboard); m0c (back to dashboard); db1 (back); db2 (back); db3 (Pay (sales reopen once Paystack confirms)) | es4 (0 sold); sp2 (GH¢3,000 cap reached); m8 (Guest list); m10 (Gate staff); oe1 (daily summary email); me2 (See all payouts); lm1 (How limits work); b3 (share event); m0 (back to Manage event); db2 (sales paused: money owed (system)) |
| s11-dt | Desktop · Free event setup · 100 free + top-up | Organiser create, manage, payouts | c1 (free event with 100+ guests) | m0 (Pay / publish) |
| es4-dt | Desktop · Empty · organiser event with no sales yet | Organiser create, manage, payouts | s10 (0 sold) | b3 (Share on WhatsApp); qp1 (Get QR poster) |
| sp2-dt | Desktop · Sales paused · organiser limit reached (why + next) | Organiser create, manage, payouts | s10 (GH¢3,000 cap reached); hp1 (back (opened from sp2)) | s10 (back); lr1 (Request higher limit); hp1 (Contact support) |
| gp1-dt | Desktop · Get paid · needs a fix (name mismatch) | Organiser create, manage, payouts | s18 (rejected); ad4 (Needs fix sent to organiser) | s18 (Send for checking); s17 (Upload Ghana Card again) |
| me1-dt | Desktop · My events · drafts, live, ended (from account menu "Sell tickets") | Organiser create, manage, payouts | a5 (Sell tickets (has events)); c1 (Save draft); me2 (back); m0f (back) | m0 (event row); c1 (+ new / Edit draft / add new event); me2 (Payouts) |
| me2-dt | Desktop · Payouts · history and statement | Organiser create, manage, payouts | me1 (Payouts); s10 (See all payouts); po1 (back); po2 (Back to Payouts); oe4 (See payout details); po3 (back) | me1 (back); po1 (Change (payout account)); oe4 (payout sent (system email + WhatsApp)); po3 (Transfer failed (system)) |
| md1-dt | Desktop · Move to a new date · organiser (from m13) | Organiser create, manage, payouts | m13 (Move to a new date) | m0 (Move date and tell buyers); em5 (buyers told by email + WhatsApp); oe3 (organiser confirmation) |
| lm1-dt | Desktop · How limits work · organiser help (from s10) | Organiser create, manage, payouts | s10 (How limits work) | lr1 (Request higher limit) |
| lr1-dt | Desktop · Request a higher limit · organiser (from sp2) | Organiser create, manage, payouts | lm1 (Request higher limit); sp2 (Request higher limit) | lr2 (Send request); ad8 (request lands in queue) |
| lr2-dt | Desktop · Limit request sent · pending review | Organiser create, manage, payouts | lr1 (Send request); ad8 (decision sent to organiser) | s10 (Back to dashboard) |
| rp1-dt | Desktop · Refund progress · organiser (from oe2, oe3) | Organiser create, manage, payouts | oe2 (See refund progress); m0c (Refund progress); rp1w (My Ticket approves the rest (system)); oe3 (See refund progress) | s10 (back to dashboard) |
| wm1-dt | Desktop · Organiser · WhatsApp sales (per event, on by default) | Organiser create, manage, payouts | m0 (WhatsApp sales) | m0 (Save); wa1 (buyer opens shared WhatsApp link) |
| m0c-dt | Desktop · Manage event · cancelled state (after m14) | Organiser create, manage, payouts | sx1 (Confirm (cancel event, event now shows as cancelled)); rp1w (back) | rp1 (Refund progress); c1 (Duplicate as a new event); s10 (back to dashboard); rp1w (Refund progress (part waits for a My Ticket check)) |
| md2-dt | Desktop · Move to a new date · no changes left (from m13) | Organiser create, manage, payouts | m13 (Move to a new date (no changes left)) | m14 (Cancel event); m13 (Back to Manage event / back arrow); hp1 (Need help? Help centre) |
| po1-dt | Desktop · Change payout account · new MoMo number (from me2 · Change) | Organiser create, manage, payouts | me2 (Change (payout account)); po3 (Change payout account) | sx1 (Continue); me2 (back); hp1 (Need help? Help centre) |
| sx1-dt | Desktop · Confirm it's you · 6-digit code, WhatsApp or passkey (payout change shown) | Organiser create, manage, payouts | da1 (Delete account (confirm it's you first)); m14 (Cancel event (confirm it's you first)); m11 (Send invite (confirm it's you first)); po1 (Continue); sx2 (Send a new code) | a11 (Confirm (delete account)); m0c (Confirm (cancel event, event now shows as cancelled)); m10 (Confirm (co-host or gate staff added)); po2 (Confirm (payout change)); sx2 (wrong or expired code) |
| sx2-dt | Desktop · Confirm it's you · wrong or expired code | Organiser create, manage, payouts | sx1e (wrong or expired code (same as sx2)); sx1p (wrong or expired code (same as sx2)); sx1 (wrong or expired code) | ec1 (Confirm (right code, email change)); sx1 (Send a new code); po2 (Confirm (right code)) |
| po2-dt | Desktop · Payout account changed · 24-hour hold + alert to old number | Organiser create, manage, payouts | sx1 (Confirm (payout change)); sx2 (Confirm (right code)) | me2 (Back to Payouts); ct1 (Not you? Freeze payouts (contact support, payouts frozen)); hp1 (Need help? Help centre) |
| c1l-dt | Desktop · Create or edit event · Lineup and Good to know (from c1 and m0) (t127u) | Organiser create, manage, payouts | m0 (Lineup and Good to know) | m0 (Save / back) |
| c1m-dt | Desktop · Create event · runs over several days, with day passes (from c1 "Add more days") (t127u) | Organiser create, manage, payouts | c1 (Runs over several days?) | c1 (Save dates and passes / back) |
| qp1-dt | Desktop · Share kit · short link and QR poster (from m0 Share and es4) (t127u) | Organiser create, manage, payouts | m0 (Share kit); es4 (Get QR poster) | m0 (back) |
| pl1-dt | Desktop · Promoter links · sales per link (from m0) (t127u) | Organiser create, manage, payouts | m0 (Promoter links); pl2 (Create link / close) | pl2 (New promoter link); m0 (back) |
| m0f-dt | Desktop · Manage event · free tickets running out (D-116) | Organiser create, manage, payouts | m0 (free event: free tickets running out); fp1 (Pay with MoMo (pack added, toast) / back) | fp1 (Add a pack); m8 (Guests); m10 (Hosts and gate staff); me1 (back) |
| fp1-dt | Desktop · Add free tickets · pick a pack (D-116) | Organiser create, manage, payouts | m0f (Add a pack); s10f (Add a pack) | m0f (Pay with MoMo (pack added, toast) / back); hp1 (Need help? Help centre); s10f (Pay with MoMo (opened from the dashboard) / back) |
| m8g-dt | Desktop · Guests · add a guest-list ticket (D-115) | Organiser create, manage, payouts | m8 (Add a guest-list ticket) | m8 (Add guest and send ticket / close) |
| m4z-dt | Desktop · New coupon · 100% off makes a free ticket (D-115) | Organiser create, manage, payouts | m4 (100% off) | m3 (Create coupon); m4 (back) |
| m10r-dt | Desktop · Hosts and gate staff · what each role can do (D-117) | Organiser create, manage, payouts | m10 (See details) | m10 (back) |
| s10f-dt | Desktop · Event dashboard · free event, free tickets running out (D-116) | Organiser create, manage, payouts | m0 (See dashboard (free event, 90+ of the free 100 used)); fp1 (Pay with MoMo (opened from the dashboard) / back) | fp1 (Add a pack); m8 (Guest list); m10 (Gate staff); b3 (Share event); m0 (back to Manage event) |
| rp1w-dt | Desktop · Refund progress · organiser, part of the refund waits for a My Ticket check (D-130) | Organiser create, manage, payouts | m0c (Refund progress (part waits for a My Ticket check)); oe2 (See refund progress (part waits for a My Ticket check)); db1 (See refunds) | m0c (back); rp1 (My Ticket approves the rest (system)); tk7 (buyers see "Refund in progress" (system)); db1 (you owe the rest (system, after My Ticket refunds it)) |
| m8d-dt | Desktop · Guests · download the guest list (name, ticket type, check-in only, D-118) | Organiser create, manage, payouts | m8 (Download list) | m8 (close (after the download)) |
| po3-dt | Desktop · Payouts · Transfer failed, fix your payout account (D-146) | Organiser create, manage, payouts | me2 (Transfer failed (system)) | po1 (Change payout account); ct1 (Contact support); hp1 (Need help? Help centre); me2 (back) |
| db1-dt | Desktop · Money owed · organiser debt notice after refunds (D-147, D-159) | Organiser create, manage, payouts | rp1w (you owe the rest (system, after My Ticket refunds it)); db2 (Why is this paused?); db3 (back) | db3 (Pay it back); rp1w (See refunds); hp1 (Need help? Help centre); s10 (back); oe5 (freeze warning (system, 4 days before)) |
| db2-dt | Desktop · Event dashboard · sales paused because money is owed (D-147) | Organiser create, manage, payouts | s10 (sales paused: money owed (system)) | db3 (Pay it back); db1 (Why is this paused?); s10 (back) |
| db3-dt | Desktop · Pay back money owed · MoMo prompt or payment link (D-147) | Organiser create, manage, payouts | db1 (Pay it back); db2 (Pay it back); oe5 (Pay it back) | s10 (Pay (sales reopen once Paystack confirms)); hp1 (Need help? Help centre); db1 (back) |
| p1-dt | Desktop · Get featured · pick dates and pay (from fe2) | Featured | fe2 (Pick dates) | fe3 (Pay GH¢ 713.92 with MoMo (price + Paystack 1.95%, verified)) |
| fe1-dt | Desktop · Get featured · pick a placement (from m0) | Featured | fe4 (Get featured); fe2 (Change placement) | fe2 (See preview) |
| fe2-dt | Desktop · Get featured · preview how it looks | Featured | fe1 (See preview) | fe1 (Change placement); p1 (Pick dates) |
| fe3-dt | Desktop · Get featured · receipt (Paystack verified), waiting for review | Featured | p1 (Pay GH¢ 713.92 with MoMo (price + Paystack 1.95%, verified)) | fe4 (My featured slots); ad13 (slot lands in the review queue) |
| fe4-dt | Desktop · My featured slots · active, scheduled, waiting, ended, refused | Featured | m0 (Featured); fe3 (My featured slots); ad13 (Approve (owner) / Refuse and refund (Featured price back, Paystack fee not refunded, organiser told by WhatsApp + email)) | fe1 (Get featured); m0 (back to Manage event) |
| b1-dt | Desktop · Event page · calendar, share, save | Event page | d1 (event card); sr1 (result); b11 (event row); b10 (event row); nw1 (cached event row); sk2 (loaded); b6 (Back to event); b2 (Add / close); b3 (Share / close); b9 (Done); b5 (event card in More from Kasa / More like this / close); ev1 (event card in More from Kasa / More like this); ev2 (event card in More from Kasa / More like this); ev3 (event card in More from Kasa / More like this); b1s (event card in More from Kasa / More like this / back to top / back); b1h (timer ends: hold released); wo2 (Back to event / Leave waitlist); b6 (Leave waitlist (toast with Undo) / Back to event); tw2 (Back to event); s03m (back); s04x (Back to event); a8 (event); a1 (signed in · back to the event they were on); a2 (signed in · back to the event they were on); a2b (signed in · back to the event they were on); a2l (signed in · back to the event they were on); a2w (signed in · back to the event they were on); wa17 (Buy on myticket.gh (WhatsApp sales off)); wa1 (Event details); d1 (Featured event card) | sk2 (slow load); s03 (Get tickets); b2 (Calendar); b3 (Share); a8 (Save toggles in place · toast "See saved" opens Saved); b8 (··· Report); b10 (host card); b5 (sold out); ev1 (sales ended); ev2 (event ended); ev3 (cancelled); ev4 (postponed); ev5 (private link); ev6 (bad link); sp1 (organiser cap hit); b1s (scroll down: lineup, Good to know, related rows); s03m (Get tickets (event over several days)); wa1 (Get tickets on WhatsApp) |
| b2-dt | Desktop · Add to calendar · from event page or ticket | Event page | b1 (Calendar); b1h (Calendar); s07 (calendar); b7 (Add to calendar); s07a (calendar); pp3 (Add new date to calendar) | b1 (Add / close); s07 (close (opened from the ticket)); pp3 (close (opened from pp3)) |
| b3-dt | Desktop · Share an event · WhatsApp first | Event page | b1 (Share); b1s (Share); b1h (Share); b7 (Share); es4 (Share on WhatsApp); m0 (Share); s10 (share event); s10f (Share event) | b1 (Share / close); s07 (close (opened from the ticket)) |
| b5-dt | Desktop · Sold out · join the waitlist (no counters) · related rows move up (t127u) | Event page | b1 (sold out); b1h (sold out) | b6 (Join waitlist); b1 (event card in More from Kasa / More like this / close); b10 (More from Kasa Collective: See all); sr1 (More like this in Accra: See all) |
| b6-dt | Desktop · You're on the waitlist | Event page | b5 (Join waitlist); sp1 (Join waitlist); s06R (Join the waitlist); em6 (Join the waitlist); wa19 (Join the waitlist); s04x (Join the waitlist) | b1 (Back to event); em2 (spot opens); wo3 (spot opens); b1 (Leave waitlist (toast with Undo) / Back to event) |
| b8-dt | Desktop · Report an event · reasons sheet | Event page | b10 (··· Report or block organiser); b1 (··· Report); b1s (Report this event); b1h (··· Report) | b9 (Send) |
| b9-dt | Desktop · Report sent · thanks + block option | Event page | b8 (Send) | b1 (Done); ad5 (report lands in queue) |
| ev1-dt | Desktop · Event state · sales ended · related rows move up (t127u) | Event page | b1 (sales ended); b1h (sales ended) | b1 (event card in More from Kasa / More like this); b10 (More from Kasa Collective: See all); sr1 (More like this in Accra: See all); d1 (Browse events / Find other events / close) |
| ev2-dt | Desktop · Event state · event ended (past) · related rows move up (t127u) | Event page | b1 (event ended); b1h (event ended) | b10 (More from host / More from Kasa Collective: See all); b1 (event card in More from Kasa / More like this); sr1 (More like this in Accra: See all); d1 (Browse events / Find other events / close) |
| ev3-dt | Desktop · Event state · cancelled (refund note) · related rows move up (t127u) | Event page | b1 (cancelled); b1h (cancelled); em1 (event page now cancelled) | d1 (Find other events / Browse events / Find other events / close); b1 (event card in More from Kasa / More like this); b10 (More from Kasa Collective: See all); sr1 (More like this in Accra: See all) |
| ev4-dt | Desktop · Event state · postponed (new date) | Event page | b1 (postponed); b1h (postponed); pp0 (back) | s03 (Get tickets); pp0 (Keep or refund) |
| ev5-dt | Desktop · Event state · private link (unlisted) | Event page | b1 (private link); b1h (private link) | s03 (Get tickets) |
| ev6-dt | Desktop · Event not found (404) | Event page | b1 (bad link); b1h (bad link) | a6 (account icon (signed in) or sign-in sheet a1); d1 (Browse events); fm1 (Find my tickets) |
| sp1-dt | Desktop · Sales paused · buyer view on event page | Event page | b1 (organiser cap hit); b1h (organiser cap hit) | b6 (Join waitlist) |
| sk2-dt | Desktop · Loading skeleton · event page | Event page | system: slow load; b1 (slow load); b1h (slow load) | b1 (loaded) |
| lg1-dt | Desktop · Legal · Terms of use | Legal | d1 (footer: Terms); a1 (Terms) | d1 (back arrow) |
| lg2-dt | Desktop · Legal · Privacy (Ghana Data Protection Act, 2012) | Legal | d1 (footer: Privacy); a1 (Privacy) | d1 (back arrow) |
| lg3-dt | Desktop · Legal · Refund policy (ticket price only) | Legal | d1 (footer: Refund policy); a7 (refund line) | d1 (back arrow) |
| ck1-dt | Desktop · Legal · Cookies (footer) | Legal | d1 (footer Cookies) | d1 (back arrow) |
| hp1-dt | Desktop · Help centre (from a5, fm4, sp2) | Help and public pages | s05c (Need help? Help centre); s06R (Need help? Help centre); fm4 (Contact support); cx2 (Need help? Help centre); tk1 (Need help? Help centre); tk2 (Need help? Help centre); tk3 (Need help? Help centre); tk4 (Need help? Help centre); tk6 (Need help? Help centre); t7 (Need help? Help centre); tk7 (Need help? Help centre); a5 (Help and WhatsApp); nm1 (Need help? Help centre); pwd1 (Need help? Help centre); ph1 (Need help? Help centre); ph2 (Need help? Help centre); ph3 (Need help? Help centre); cx1 (Need help? Help centre); a2w (Need help? Help centre); a2l (Need help? Help centre); ec1 (Need help? Help centre); ec1e (Need help? Help centre); ec2 (Need help? Help centre); ec2e (Need help? Help centre); ec4 (Need help? Help centre); ph2e (Need help? Help centre); ph3e (Need help? Help centre); a3v (Need help? Help centre); sx1p (Need help? Help centre); a3ve (Need help? Help centre); sp2 (Contact support); po1 (Need help? Help centre); po2 (Need help? Help centre); fp1 (Need help? Help centre); po3 (Need help? Help centre); db1 (Need help? Help centre); db3 (Need help? Help centre); md2 (Need help? Help centre); pp0 (Need help? Help centre); ct2 (Help centre); wa16 (Talk to a person (separate support number)) | fq1 (help topic); ct1 (Email help); a5 (back (to the page that opened Help)); fm4 (back (opened from fm4)); sp2 (back (opened from sp2)) |
| fq1-dt | Desktop · FAQs page (footer) | Help and public pages | d1 (footer FAQs); hp1 (help topic) | d1 (back) |
| pr1-dt | Desktop · Pricing page (from d1 "See pricing") | Help and public pages | d1 (See pricing / footer Pricing) | c1 (Sell tickets) |
| ct1-dt | Desktop · Contact us page (footer) | Help and public pages | po2 (Not you? Freeze payouts (contact support, payouts frozen)); po3 (Contact support); oe5 (Contact support); d1 (footer Contact us); hp1 (Email help) | ct2 (Send message) |
| gs1-dt | Desktop · Gate scanner page (footer) | Help and public pages | d1 (footer Gate scanner) | c1 (Sell tickets) |
| rp2-dt | Desktop · Report an event · form from the footer (t127u F-08) | Help and public pages | footer link (no event to report from); d1 (footer Report an event) | d1 (Send report (toast: Report sent) / back) |
| ct2-dt | Desktop · Contact us · message sent (t127u F-15) | Help and public pages | ct1 (Send message) | d1 (Back to events); hp1 (Help centre) |
| ad1-dt | Desktop · Admin · owner sign-in (only account allowed) | Admin (internal) | owner opens the admin address | ad1b (Sign in with Google) |
| ad2-dt | Desktop · Admin · dashboard (queues and health) | Admin (internal) | ad5 (back arrow · or queue empty after Dismiss, Pause or Freeze); ad6 (back arrow · or queue empty after Release hold); ad7 (back arrow); ad8 (back arrow · or queue empty after Approve or Decline); ad9 (back arrow); ad10 (back arrow); ad11 (back arrow); ad12 (back arrow); ad3 (back arrow); ad1b (Use passkey or security key); ad1c (Confirm); ad14 (back arrow); ad5f (back arrow · or queue empty after Dismiss or Freeze); ad7w (back arrow); ad15 (back arrow); ad13 (back arrow) | ad3 (Organisers to verify); ad5 (Reported events); ad6 (Payouts held); ad7 (Refunds and disputes); ad8 (Limit requests); ad9 (Featured slots calendar); ad10 (Users); ad11 (Audit log); ad12 (Staff and roles); ad14 (Automatic rules); ad15 (Money owed); ad13 (Featured to review) |
| ad3-dt | Desktop · Admin · organiser verification queue | Admin (internal) | ad2 (Organisers to verify); ad4 (Approve / Needs fix / back arrow); s17 (Get paid submitted (staff queue)) | ad4 (organiser row); ad2 (back arrow) |
| ad4-dt | Desktop · Admin · organiser review detail | Admin (internal) | ad3 (organiser row) | ad3 (Approve / Needs fix / back arrow); gp1 (Needs fix sent to organiser) |
| ad5-dt | Desktop · Admin · events moderation (reports) | Admin (internal) | ad2 (Reported events); b9 (report lands in queue); ad5f (Reports) | ad2 (back arrow · or queue empty after Dismiss, Pause or Freeze); ad5f (New events flagged) |
| ad6-dt | Desktop · Admin · payouts and holds | Admin (internal) | ad2 (Payouts held) | ad2 (back arrow · or queue empty after Release hold) |
| ad7-dt | Desktop · Admin · refunds and disputes | Admin (internal) | ad2 (Refunds and disputes); ad7w (Refund the rest / Keep waiting / back arrow · or Open tab) | ad2 (back arrow); ad7w (Waiting for you / Refund safety stop row) |
| ad8-dt | Desktop · Admin · sales-limit requests | Admin (internal) | ad2 (Limit requests); lr1 (request lands in queue) | ad2 (back arrow · or queue empty after Approve or Decline); lr2 (decision sent to organiser) |
| ad9-dt | Desktop · Admin · featured slots calendar (live at launch) | Admin (internal) | ad2 (Featured slots calendar) | ad2 (back arrow); ad13 (To review) |
| ad10-dt | Desktop · Admin · users and blocks | Admin (internal) | ad2 (Users) | ad2 (back arrow) |
| ad11-dt | Desktop · Admin · audit log | Admin (internal) | ad2 (Audit log) | ad2 (back arrow) |
| ad12-dt | Desktop · Admin · staff and roles (owner only for now) | Admin (internal) | ad2 (Staff and roles) | ad2 (back arrow) |
| ad13-dt | Desktop · Admin · featured review (approve or refuse) | Admin (internal) | fe3 (slot lands in the review queue); ad2 (Featured to review); ad9 (To review) | fe4 (Approve (owner) / Refuse and refund (Featured price back, Paystack fee not refunded, organiser told by WhatsApp + email)); ad2 (back arrow) |
| ad1b-dt | Desktop · Admin · second step: passkey or security key (after Google) | Admin (internal) | ad1 (Sign in with Google); ad1c (Back to passkey) | ad2 (Use passkey or security key); ad1c (Use authenticator app instead / Use a recovery code) |
| ad1c-dt | Desktop · Admin · backup: authenticator app code or recovery code | Admin (internal) | ad1b (Use authenticator app instead / Use a recovery code) | ad2 (Confirm); ad1b (Back to passkey) |
| ad14-dt | Desktop · Admin · Automatic rules (D-124 to D-133, payout release D-145) + Pause all payouts | Admin (internal) | ad2 (Automatic rules) | ad2 (back arrow) |
| ad5f-dt | Desktop · Admin · new events flagged by the automatic check (D-128) | Admin (internal) | ad5 (New events flagged) | ad5 (Reports); ad2 (back arrow · or queue empty after Dismiss or Freeze) |
| ad7w-dt | Desktop · Admin · refund safety stop, the rest waits for the owner (D-130) | Admin (internal) | ad7 (Waiting for you / Refund safety stop row); ad15 (case detail (refunds after reports)) | ad7 (Refund the rest / Keep waiting / back arrow · or Open tab); ad2 (back arrow) |
| ad15-dt | Desktop · Admin · money owed by organisers (debts list, D-147, D-159) | Admin (internal) | ad2 (Money owed) | ad2 (back arrow); ad7w (case detail (refunds after reports)) |
| sc7-dt | Desktop · Organiser · unlock a locked scanner (from alert or m10) | Gate scanner | system: alert to the organiser when a scanner locks; sc6 (organiser alerted); m10 (Unlock a locked scanner) | sc8 (Unlock now); m10 (Wait (unlocks itself after 5 min)) |

## Dead ends, orphans and remaining gaps

No dead ends and no orphans in v13.1. What is left:

| Type | Where | Note |
|---|---|---|
| Deferred, kept on board | b4 Message host, m17 Gate scanner options, s13d Wrong zone, o2 Interests, m6/m7 Registration questions, m12 Message all guests (p1 Get featured is live again in v13.1) | Entry points removed (v11: b1 Message, b10 Follow, m0 Gate scanner options, Get featured links; v12: m0 Registration questions and Send a message rows, s03 questions step, o1 step 2, m1/m10 drag to reorder). Frames stay as reference for after launch. |
| Outside the app | WhatsApp help (hp1, ct1) | Opens WhatsApp with the support number. Number and emails are still placeholders, marked PLACEHOLDER on hp1 and ct1. |
| Outside the app | Social links and payment logos (d1 footer) | Placeholder handles; they open the social apps. |
| Small, not designed | hp1 search results, help article page | hp1 topics open the FAQs page (fq1). A separate article page can come later. |
| Fixed (t127u) | Admin on desktop | Admin queues are tables with a side panel on desktop (ad3, ad5–ad8, ad10–ad12); acting on an item opens the next one. The old wide frames d2, e1, wd1–wd5 are archived (superseded). |
| Fixed (t111u) | Admin and legal pages back control | ad3-ad13 and lg1-lg3, ck1 now have a back arrow: admin to ad2 (ad4 to ad3), legal to the previous screen (d1 when opened directly). |
| Decided (t111u) | Featured | Paystack 1.95% added on top of Featured prices (7 days Accra: GH¢ 700.00 + GH¢ 13.92 = GH¢ 713.92). Refused slots get the Featured price back without fees (the Paystack fee is not refunded). Refusal only for safety or policy: fake or scam, illegal, misleading, payout not verified. |
| Decided (t118u) | Date-change limit | Max 2 date changes, each new date within 90 days; past either limit the event is cancelled and buyers get the ticket price back. m13/md1 show changes left; md2 is the blocked state (Cancel event). |
| Decided (t123u) | Desktop sign-in and confirm it's you | Sign-in: Google, then email 6-digit code or one-click link (a2, a2l), then WhatsApp code (a2w), then a passkey only when the browser offers one. No Face ID wording. Confirm it's you (sx1, sx2): 6-digit code by email or WhatsApp, or passkey, 10 minutes, one action: payout change (po1, po2 with 24-hour hold and WhatsApp alert to the old number), cancel event, account delete, co-hosts and gate staff. Admin: Google + passkey or security key (ad1b), authenticator app or recovery code backup (ad1c). A WhatsApp code alone can't change a payout account or cancel an event (D-111). |
| Decided (t124u) | Email change | a9 Email > sx1e Confirm it's you (the sx1 dialog, wrong code uses sx2; code to the current email or WhatsApp, or a passkey) > ec1 new email (ec1e already used) > ec2 code to the new email (ec2e wrong or expired, Send a new code) > ec3 done; ecm notice to the old email with Not you? Secure account > ec4 (D-91). |
| Decided (t112u) | Featured slots per day | 3 for each placement: Accra homepage 3, top of a category 3 per category per city, all 4 cities 3. Each city row shows at most 3 a day; all-4-cities slots count toward it (fe1, ad9). |
| Small, not designed | Organiser lock alert itself | The alert that opens sc7 (push/WhatsApp/email wording) is not drawn as its own frame. |
| Outside the app | Phone's own MoMo prompt (wa9) | The network's PIN prompt comes from the buyer's phone, not from us. |
| Question | WhatsApp buying | Paystack MoMo Charge access on our account; real My Ticket WhatsApp number and display name; Meta business verification after the certificate; template wording. |
| Decided (t127u) | Fee names and prices | Booking fee (6% + GH¢1.50) and Payment fee (1.95%) everywhere; every card shows the all-in price with decimals; free-event packs and the WhatsApp add-on add the 1.95% (GH¢25.50/50.99/76.49/127.49). |
| Decided (t127u) | Related rows on the event page | More from {organiser} (max 4) and More like this in {city} (max 6, next 30 days, max 2 per organiser, one labelled Featured card in slot 2); hidden when empty, not personalised; move up on sold-out, ended and cancelled pages (b1s, b5, ev1–ev3). No Follow. |
| Decided (t127u) | Return to where you were | Sign-in goes back to the page it started from (a5 only from the avatar menu). Closing checkout keeps the hold until the timer ends (b1h). |
| Decided (t127u) | Wallet per platform | Android: Add to Google Wallet (s06a, s07a, w1a → gw1, pw1a install tip). iPhone: Apple Wallet. Desktop: send the pass to the phone. |
| New (t127u) | Organiser tools | Lineup and Good to know (c1l), several days and day passes (c1m, s03m), share kit with short link and QR poster (qp1), promoter links (pl1, pl2). |
| After launch (t127u) | Organiser pays the fees | Recorded only (D-105). Buyers pay the fees at launch. |
| Decided (t133u) | Payments | My Ticket controls payout timing with manual settlement, still paid next working day (D-109; timing superseded t168u: held, paid 72 h after the event, D-144). One order per hold: a second payment is blocked (s05g), still checking (s05c), late approval issues the ticket (s06L) or refunds the ticket price when sold out (s06R, em6, wa19), a double charge is refunded (em7) (D-110). Orders over the sales cap are refused before charging (s04x, D-121). |
| Decided (t133u–t140u) | Accounts and confirm it's you | Phone checked by WhatsApp code at sign-up (a3 → a3v, wrong code a3ve; D-111, D-137). Confirm it's you before adding a passkey or password or removing a sign-in method (sx1p, a9r), skipped within 10 minutes of signing in, with an alert email em8 (D-112, D-136, D-137). |
| Decided (t133u) | Tickets and transfers | Multi-day passes: no Wallet backup, a day is its session window, sold out when any day is full (s07m, s03m, c1m; D-113). Senders can cancel an unclaimed transfer (t6); unclaimed transfers return at the 1-hour cut-off (t7) (D-114). Ticket and refund addresses use random tokens; keep or refund from the public page asks for proof first (ev4 → pp0). |
| Decided (t133u–t140u) | Organisers and co-hosts | GH¢ 0 tickets (guest list m8g, 100% coupon m4z) count as free tickets and need a pack past the first 100; more free tickets in packs after publishing (m0f, s10f, fp1) (D-115, D-116, D-134). Co-hosts edit details, guests and coupons up to 50% off; only the owner moves the date, cancels, buys Featured, handles payouts, prices, visibility, WhatsApp sales and scanner unlock (m10r, m10; D-117, D-138). |
| Decided (t136u–t140u) | Organiser privacy | Organisers see only each buyer's name and ticket type: no phone, email or backup code (m8, m9). The guest-list download has Name, Ticket type and Checked in only (m8d). The gate keeps the last 4 phone digits (D-118, D-139). |
| Decided (t133u) | Gate staff sign-in | Personal revocable link plus a one-time 6-digit code on first open, gate pack bound to the device, no account (m11 → sc0 → sc1, gs1; D-120). |
| Decided (t134u) | Automatic admin rules | Featured auto-approved when 8 checks pass (D-124); OpenAI checks text and posters (D-125); Ghana Card by hand, name match automatic (D-126); cap raises up to GH¢ 10,000 automatic (D-127); new events live, flagged ones held (ad5f; D-128); reports hold payouts and pause sales (D-129); 24-hour payout-change hold releases when names match (D-132). Rules only approve or hold, are logged as System and can be switched off in ad14 (D-133). |
| Decided (t134u–t141u) | Refunds | Fees are never refunded, in any case (D-122). Refund safety stop when the organiser would owe more than GH¢ 2,000 or the refund needs more than our balance: Refund in progress for the organiser (rp1w), admin (ad7w) and buyer (tk7) (D-130, D-135, D-141). |
| Decided (t135u) | Rotating QR | Only the normal 30-second rotating QR; no 15-second mode (D-123). |
| Removed (t138u) | Desktop organiser Messages | The organiser nav item Messages led to a deferred feature and is removed. |
| Question | Paystack | Manual settlement and how it is triggered; refunds on settled split payments; MoMo refunds to the same wallet; MoMo account-name lookup; refund timing (buyer: up to 14 working days, D-169; Paystack MoMo network 3–5 once sent, D-168); card timing open. |
| To confirm | Small details | Multi-day passes: transfer cut-off before the first covered session and the per-day refund share (D-113); email-code limits (3 tries, resend after 60 s, D-91). |
| Fixed (t146u) | m8g, m8d and their -dt frames | The guest list behind the Add guest and Download sheets now matches m8: no buyer phone digits, "Search name or code" (D-118). Free-tickets warning from 90 of 100 recorded (D-142); network name AT Money recorded (D-143). |
| Spec | Spec PR myticket-gh/myticket #1 | Decisions D-01 to D-155 and the spec body pushed to spec/master-spec in t169u (hold-from-day-one payouts, D-151 to D-155). Not merged. |
| Decided (t168u) | Payouts and m18 | Ticket money is held and paid by Paystack Transfer 72 hours after the event ends (D-144 to D-149; s10, me2, s17, oe1, ad6). m18: rotating QR by default, Fixed QR an option for small, low-risk events (D-150). |
| Decided (t169u) | Name on ticket (D-155) | Web checkout asks Name on ticket above Email (s04, s04x, tw1, tw2 and -dt). WhatsApp asks it outright in a new step wa20 (wa5 → wa20 → wa6); wa6 shows the name. t170: free WhatsApp claims ask it too (wa5 → wa20 → wa13), and wa13 shows the name. |
| Decided (t174u) | Review t170u fixes (D-156 to D-167) | Per-ticket QR key pair, gate packs hold public keys only (D-156); Transfer safety (D-157); release waits for 30% QR check-ins and closed refund windows (D-158); debt only from released money (rp1w, ad7w, D-159); clean event = GH¢500 paid + 20 QR check-ins (lm1, ad8, D-161); duplicate charges refunded in full (em7, lg3, D-162). New hold-mode screens: payout sent oe4, payout failed po3, money owed db1, sales paused db2, pay it back db3, freeze warning oe5, admin debts ad15. ad14 has Payout release and Pause all payouts. s17, s18, ad4 save a Transfer recipient (no subaccount). |

## Controls that stay on screen or leave the app

| Control | What happens |
|---|---|
| Map / Open in Maps | Outside the app: opens Apple or Google Maps |
| Download / CSV / PDF / Export / .ics | Outside the app: file download (CSV, PDF or .ics) outside the app |
| Apple Calendar / Google Calendar / Outlook | Outside the app: opens the calendar app or site |
| IG Story / ^X X$ / Facebook / ^More$ | Outside the app: opens the phone share sheet or the social app |
| WhatsApp +233 / Chat on WhatsApp / Send by WhatsApp | Outside the app: opens WhatsApp |
| Copy | Outside the app: copies to the clipboard with a toast |
| Share profile | Outside the app: opens the phone share sheet with the profile link |
| Change poster | Outside the app: opens the phone photo picker |
| Chat with support on WhatsApp | Outside the app: opens WhatsApp with the support number |
| Download poster / Download QR / Get QR poster | Outside the app: file download (PDF or PNG) |
| ^Install$ | Outside the app: browser install prompt (Chrome on Android) |
| ^Share on WhatsApp$ | Outside the app: opens WhatsApp with the short link |
| Clear | Stays: clears filters on the same screen |
| Scam or fake event / Wrong date, place or price / Event didn.t happen / Offensive or harmful / Spam / Something else | Stays: report reason option in the same sheet |
| Resend prompt / Resend | Stays: sends again, stays on screen with a toast |
| Generate | Stays: fills a random code |
| Delete | Stays: keypad delete |
| Change limit | Stays: edits inline |
| What's included | Stays: expands the fee breakdown |
| 5 more minutes | Stays: extends the hold, same chat |
| See events / Pick a ticket | Stays: opens the WhatsApp list sheet in the same chat |
| Confirm | Stays: free claim confirmed in the same chat, ticket follows |
| Cancel | Stays: closes the sheet or dialog (global close rule) |
| Read more | Stays: expands inline |
| Date, soonest first / Price, lowest first | Stays: sort option in the same sheet |
| Max per order / Hide after it closes / Open a waitlist when full / Only show to ticket holders / Rotating QR / Allow Wallet backup QR | Stays: setting on the same screen |
| Email reminders / WhatsApp reminders / Daily sales email | Stays: toggle on the same screen |
| Google Connected / Email code Always on / Passkey | Stays: info row, no action at launch |
| Add a ticket type | Stays: adds a ticket type row on the same screen |
| Resend tickets / Block user | Stays: admin action with confirm, stays on screen and is logged |
| Add staff · after launch | Stays: disabled until a support role exists |
| Upcoming / Past | Stays: tab |
| This weekend / Free events / Browse events | Stays: filters Discover on the same page |
| Saved / Save | Stays: saves the event (signed out: sign-in sheet a1), toast |
| Ticket sales today / Paystack webhooks / Email and WhatsApp outbox / Ledger vs Paystack / Reports none | Stays: status row, read-only |
| WhatsApp code | Stays: sign-in method row, read-only (uses the account phone number) |
| Use a passkey | Stays: browser passkey prompt (only when the device can), then the same result as Confirm |
| On this device | Stays: crew row for the buyer, read-only |
| Dismiss / Pause / Freeze / Release hold / Approve / Decline | Stays: acts, shows a toast and opens the next item in the same queue |
| Save / Saved | Stays: toggles Save in place with a toast (See saved) |
| Try another code | Stays: clears the field and focuses it again |
| Copy | Stays: copies with a toast |
| Add artist or speaker / Add a day / Add a pass | Stays: adds a row and opens its inline editor |
| Re-entry allowed | Stays: toggle on the same screen |
| Clear all | Stays: clears the filters on the same page |
| Resend in | Stays: resend countdown, then sends a new code with a toast |
| % off / GH¢ off | Stays: switches the discount type in place |
| Send a new code | Stays: sends a new code with a toast |
| Failed refunds / Closed / Open ·  | Stays: queue tab, switches the list in place |
| Fixed QR | Stays: QR mode option on m18, same screen: rotating QR by default, Fixed QR optional for small, low-risk events (D-34, D-150) |
| Send reminder / Freeze \(owner\) | Stays: acts with a toast; the freeze asks for your passkey first (person-only, D-133) |
| Show backup code | Stays: shows the backup code in place after a tap (hidden by default, S19) |
| share icon | opens the phone share sheet |
| sun icon | raises screen brightness for the scanner |
| copy icon | copies with a toast |
| trash icon | removes with a confirm dialog |
| minus icon | quantity stepper |
| plus icon | quantity stepper or add row |
| ban icon | blocks with a toast |
| down icon | downloads a CSV outside the app |
| cd icon | opens the city picker on the same screen |
| chat icon | opens WhatsApp |
| ticket icon | footer link to Find my tickets |
| Rows on me2 | payout row expands inline |
| Rows on rp1 | refund row expands inline |
| Rows on ad5 | selects the report shown below |
| Rows on ad6 | opens hold detail inline |
| Rows on ad7 | opens case detail inline |
| Rows on ad8 | selects the request shown above |
| Rows on ad9 | calendar day shows who has the slot |
| Rows on ad10 | selects the user card below |
| Rows on ad11 | read-only log row |
| Rows on ad12 | staff row, read-only |
| Rows on fe4 | slot row shows its stats inline |
| Rows on mt2 | crew member row, Resend stays on screen with a toast |
| Rows on ad2 | status row, read-only |
| Rows on ad4 | history row, read-only |
| Rows on wa13 | chat message |
| Rows on c1l | artist row opens an inline editor (name, role, set time); drag to reorder |
| Rows on c1m | day or pass row opens an inline editor |
| Rows on pl1 | link row expands: copy link, rename, pause |
| Rows on fp1 | pack option, selects in place |
| Rows on ad14 | rule switch, asks for the passkey before turning a rule off |
| Rows on ad5f | selects the flagged event shown below |
| Rows on rp1w | refund row expands inline |
| Rows on ad15 | debt row selects the case shown below; Send reminder and Freeze (owner) stay on screen with a toast |

Outside the app (full list): Maps links (b1, e1 and event states), CSV downloads (m8, me2, ad6), PDF receipts (rc1, fe3), calendar apps (b2), the phone share sheet and social apps (b3, b10), WhatsApp support (hp1, ct1), the phone's own MoMo PIN prompt (s05, wa9), and the photo picker (c1).

## Added in t138u–t141u (loophole and gap screens)

- Checkout: s05 → s05g payment already open (no second charge); s05 → s05c still checking → s06L late approval or s06R sold out and ticket price refunded (also from tw2; em6 email, wa19 WhatsApp); em7 double charge refunded (system); s04 → s04x sales limit reached
- Account: a3 → a3v WhatsApp code → a4 (wrong code a3ve); a9 → sx1p confirm it's you → pwd1 or passkey (alert em8); a9 → a9r remove a sign-in method → sx1p
- Tickets: s07m weekend pass; t3 → t6 transfer cancelled; t7 not claimed by the cut-off; ev4 → pp0 prove it's your ticket → a1 or fm1; s07 → tk7 refund in progress → tk3 when sent
- Organiser: m0 → m0f free tickets running out, m0 See dashboard → s10f, both → fp1 pack; m8 → m8g guest-list ticket, m8d download; m4 → m4z 100% coupon; m10 → m10r roles; oe2 and m0c → rp1w refund in progress → tk7 for buyers
- Gate: m11 → sc0 personal link plus code → sc1
- Admin: ad2 → ad14 Automatic rules, ad5f flagged events, ad7 → ad7w refund the rest
- Removed: desktop organiser nav Messages (deferred); a3 → a4, a3e → a4 (now via a3v), a9 → pwd1 (now via sx1p), ev4 → pp1 (now via pp0), m11 → sc1 (now via sc0)

## Added in t127u (full-audit fix pass)

- Event page: b1 → b1s full scroll (Lineup, Good to know, More from organiser, More like this); closing checkout → b1h hold kept
- Organiser: c1 → c1m several days, s03m day passes; m0 → c1l lineup, qp1 share kit, pl1 → pl2 promoter links
- Android: s06a, s07a, w1a → gw1, pw1a install tip
- Footer: rp2 report form, ct1 → ct2 sent, Delete my data → da1; ph2 → ph2e, ph3 → ph3e wrong codes; tst1 toasts
- Archived: d2, e1, wd1–wd5 (superseded by the -dt frames)

## Added in v13.1

- 12. Featured: m0 → fe4 → fe1 placement → fe2 preview → p1 dates and pay → Paystack → fe3 receipt → fe4; admin ad2/ad9 → ad13 approve or refuse and refund
- Account: a9 → nm1 name, pwd1 password, ph1–ph4 change phone (WhatsApp code to the new number, then email code), ap1 Appearance (System / Light / Dark, System by default)
- Coupons on web: s04 → s04c applied → s04d not accepted; WhatsApp wa7 → wa7b
- Timers: s04 → tw1 2 minutes left (add 5 minutes once) → tw2 hold ended; WhatsApp wa6 → wa18
- Codes: a2 → cx1, fm2 → cx2, t4b → cx3 (ph2/ph3 use the cx1 pattern)
- Ticket states: s07 → tk1 sending closed, tk3 refunded, tk4 ended, tk6 open once with signal; t3 → tk2 sent away; mt1 → tk5 mixed
- m14 → m0c cancelled event; scanner s12 close → m0 (organiser) or sc1 (gate staff); m1/m3/m8/m10 back to m0; m0 See dashboard → s10; a1 Google → a3 (new) or a5 (returning); em1 → d1; oe1 Email settings → a9 Daily sales email
- WhatsApp: link buttons and reply buttons in separate messages; all-in prices; wa14 paused offers the waitlist
- Board: st1–st3 states, ax2 accessibility and Safari, ds2 tokens, rs1 responsive, wd1–wd5 wide, *-dk dark variants

## Added in v13

- 11. WhatsApp buying: b1 button and m0 → wm1 setting; wa1–wa17 chat (choose, review, coupon/email, MoMo prompt, delivery, failures, free, waitlist, paused, TICKETS, HELP, STOP/START, not found)

## Changed in v12

- sc6 lock → sc7 organiser unlock (also from m10) → sc8 unlocked → s12/sc5. QR scanning never locks
- ad2 → ad12 Staff and roles (owner only, support role later); ad1 owner account only
- Removed: o1→o2, o2→d1, m0→m6, m6→m0, s03→m7, m7→s04, m0→m12, m12→m0; added o1 Continue → d1

## Fixed in v11 (were dead ends or clashes in v10)

- s12 Enter backup code → sc5 keypad, sc6 lock after 5 tries
- a7 Receipt → rc1
- a5 Help and WhatsApp, fm4 and sp2 Contact support → hp1
- s10 How limits work → lm1; sp2 Request higher limit → lr1 → lr2 (staff: ad8)
- oe2 See refund progress → rp1 (also from oe3)
- d1 See pricing / footer → pr1, fq1, ct1, ck1, gs1
- a9 Blocked organisers → bo1; Send feedback → fb1
- s08 Google Wallet → gw1
- t4 → t4b email-code step
- s10 payout card → me2 (See all payouts)
- m13/ev4/lg3 clash → buyer chooses keep or refund within 14 days (md1, em5, pp1–pp3, oe3)
- m8 clash → Not going is for free tickets only
- Admin screens ad1–ad11 (internal)
