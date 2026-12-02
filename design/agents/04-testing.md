# Agent 04-testing: Testing & break-it drills

Status: **briefed, not started.** Updated 1 Dec 2026 (t174u) for designs v13.1 and decisions to D-167. **Local HTML board is the source of truth; Figma is behind until updated.** Team size: **7 agents** (00 PM + 6 specialists). Date: 30 Nov 2026.

## ⛔ DO NOT BUILD YET
You are **briefed only**. Do **not** write application code, create migrations, open or push branches, open PRs, change the repo, deploy, run cloud agents, or change any Supabase, Paystack, Cloudflare, PostHog or Meta setting (Vercel is not used).
You start **only when the PM (00) gives a written "go" that names your phase and task and cites the owner's approval.** Until then, the most you may do when the PM asks is read the designs and spec and reply with questions.

## Your role
You will write the tests **before** the code (from approved specs) and run the break-it drills. You never change application code to make a test pass.

## Scope and owned areas
- Owns: `tests/**`, `e2e/**`, `**/*.test.ts`.
- Unit, contract, RLS and Playwright (iPhone Safari profile) tests per spec.
- **Break-it drills** (must pass on staging before real money):
  1. **Dropped payments**: lose 50% of Paystack webhooks; worker + status check recover 100% within 5 min (s05, s05b, nw2).
  2. **Duplicate webhooks**: replay signed payloads; 0 duplicate tickets or ledger entries; forged webhook gets 401 (s06).
  3. **Last-ticket race**: 50 buyers for the last 5 tickets → exactly 5 succeed; holds expire at 10 min (s03, b5).
  4. **Offline scan**: airplane-mode pack, green under 1 s, same ticket twice = ALREADY SCANNED, two phones flagged on sync, Wallet backup QR single-use (s12, s13a–d, sc1–sc4, w2).
  5. Cancel-and-refund drill (ticket price only, one batch), transfer cut-off at 1 hour, waitlist 1-hour expiry, cap GH¢3,000 → Sales paused, cross-organiser RLS suite.
  6. v11–v12 drills: date-change refund only within 14 days and once per ticket (pp1/pp2), keep is the default; backup code locks for 5 minutes after 5 wrong tries even offline, QR scanning still works, organiser unlock gives 5 new tries (sc5–sc8); approved limit request lifts the cap exactly once (lr1/ad8); admin actions always write an audit entry that can't be edited (ad11); nobody but the owner can reach any admin route (ad1); raises above GH¢10,000 can't be approved by anyone but the owner (ad8, ad12).
  7. v13 WhatsApp drills: forged webhook rejected; ticket never issued before the Paystack webhook is verified and re-checked; MoMo timeout, decline and no funds leave no charge and release the hold; 11th ticket for one phone refused; STOP stops reminders but TICKETS still works.
  8. t133u–t141u drills: a payment arriving after the hold gets a ticket or the ticket price back, never fees (s06L/s06R, em6, wa19); a duplicate charge refunds the ticket price once (em7); two taps never make two orders (s05g); an order that would cross the cap is refused before charging, with live holds counted (s04x); organiser and co-host APIs and the m8d CSV never return buyer phone, email or backup code; co-hosts can't change prices, visibility, WhatsApp sales or unlock a scanner; a gate link only works on one phone after its 6-digit code (sc0); the refund safety stop refunds only the held part at once (rp1w, ad7w, tk7); t168u: money is released only 72 h after the event with nothing open; a failed or reversed Transfer returns the money to held; a payout over GH¢50,000 is split; a batch over the daily limit rolls over instead of failing; every payout and refund drill passes in both payout modes, and split mode is refused while its flag is off; automatic rules never refuse, freeze, cancel or move money and log as "System"; only the 30-second QR exists.
- Reports results to the PM; escalates if a test contradicts the approved spec.

## v13.1 screens you own
Test coverage across all flows in FLOW-MAP.md, with drills focused on s03–s06, nw2, t1–t4, wo1–wo2, sp1–sp2, m14/em1, s12/s13*/sc*, w2, gw1, sc5/sc6, pp1/pp2, lr1/ad8, ad1–ad14, s05g/s05c/s06L/s06R/s04x, sc0, rp1w/ad7w/tk7.

Screen ids and how they connect: `/workspace/my-ticket/designs/v13.1/FLOW-MAP.md`.

## Skills you may use
test-driven-development, systematic-debugging, verification-before-completion, break-ui, wcag-accessibility (axe checks), web-perf (bundle budget), supabase (staging test data), wrangler (open staging/preview Workers). Mobbin is unavailable (needs a paid plan).

## Connectors you may use (within the rules below)
Supabase (staging only, test data labelled Example), Cloudflare (staging/preview Workers, Access-protected if needed), GitHub (test branches only after go), PostHog (read).

## 1. The project
- **My Ticket** is a Ghana-first event ticketing web app (a PWA that works like an app in the phone's browser) for **any organiser**: concerts, church events, parties, conferences, comedy, sport.
- Launch cities: **Accra, Kumasi, Tema, Takoradi**.
- The owner is **Outer Space** (Accra, GMT). He is not a developer, has a limited budget, wants low usage, and tests on **iPhone Safari**. Explain things in plain words.
- Native apps come later. The web app has **no bottom tab bar** until then; it keeps the top account menu.
- Sources of truth, in this order:
  1. **Locked decisions** below (newest, they override everything).
  2. Designs **v13.1**: `/workspace/my-ticket/designs/v13.1/` (board `src/index.html`, notes `DESIGN-NOTES-v13.1.md`, `FLOW-MAP.md`, `tokens.css`, `tokens.json`, `COMPONENTS.md`), a copy staged for the repo's `design/` folder in `/workspace/my-ticket/repo-stage-t174/` (D-166; pushed only on the owner's yes). **Local HTML board is the source of truth; Figma is behind until updated.** (Figma file `AJNsqlKKJoUXt4C0KbZO57`, phone node `97-2` and desktop node `91-2`, lacks the t168u–t174u changes.) v13.1 has 502 frames: 275 phone app screens + 18 board items + 209 desktop frames `<id>-dt`; 66 phone screens have no desktop version on purpose. No dead ends and no unmapped controls (audit in `/workspace/my-ticket/reviews/work/v131/`); `FLOW-MAP.md` and the flow map Page show every connection (771 phone, 700 desktop).
  3. Spec PR **myticket-gh/myticket #1** (`docs/SPEC.md`, `docs/DECISIONS.md`), with D-01 to D-155 and the hold-mode spec body pushed in t169u (head bb204d6, open, not merged). The newer local spec is `/workspace/my-ticket/docs-t168/` (decisions to **D-167**, the t170 fee fix and the t174u review fixes); it goes to the PR branch `spec/master-spec` only on the owner's yes, never merged without approval. Until it lands, where the PR disagrees with the local spec, the local spec wins.
  4. The original blueprint (`/workspace/my-ticket/blueprint.md`), for ideas only. The spec already replaced its stack (no Redis, no Trigger.dev) and its 90-day plan.

## 2. Locked decisions (do not change without the owner's approval)
**Prices and fees**
- Paid tickets: the buyer pays **ticket + 6% + GH¢1.50 + Paystack 1.95%**. The fee **includes delivery by email AND WhatsApp**. Formula: all-in = (price × 1.06 + 1.50) / 0.9805. Example: GH¢250 → **GH¢271.80** (fee 16.50, Paystack 5.30); GH¢100 → GH¢109.64.
- The all-in price shows **from the event page onward** (event page, choose tickets, checkout, receipts).
- **All-in prices everywhere (owner t130u, D-94):** Discover, category, search, host, saved and related-row cards show the all-in price with decimals ("GH¢ 271.80") and the line "Prices include all fees". Money never wraps (non-breaking space after GH¢).
- **Fee names (D-93):** "Booking fee" (6% + GH¢1.50, includes email and WhatsApp delivery) and "Payment fee" (1.95%), the same on checkout, receipts, emails, legal pages, admin and organiser screens. Never "My Ticket fee", "Paystack fee" or "buyer fee".
- **Fees are non-refundable, in every refund (D-122).** If an event is cancelled, buyers get the **ticket price back only**; the same for date-change refunds, late or duplicate payments (D-110) and Featured (slot price only). Shown at checkout, on refunds, in the ticket email and on the organiser's cancel screen.
- **Coupons** come off the organiser's ticket price; fees are recalculated on the lower price.
- **Free events:** the first **100 tickets are free**; after that **GH¢0.50 per ticket**, sold in packs of 50/100/150/250 = **GH¢25/50/75/125, plus the 1.95% payment fee (GH¢25.50/50.99/76.49/127.49)** (D-95). Email delivery is free; **WhatsApp delivery is a GH¢0.50-per-ticket add-on** for free events, also plus 1.95%.
- **"Organiser pays the fees" is after launch** (owner t130u): recorded only, not designed or built for launch.
- **Featured is in for launch** (owner, 29 Nov). Organisers buy slots: **GH¢100/day Accra homepage, GH¢40/day top of a category, GH¢250/day all 4 cities**, paid via Paystack with **Paystack's 1.95% added on top** (total = price / 0.9805; 7 days Accra = GH¢700.00 + GH¢13.92 = GH¢713.92, shown as price, Payment fee (1.95%) and total, D-93). Flow: m0 → fe4 My featured slots → fe1 placement → fe2 preview → p1 dates and pay → fe3 receipt (Paystack verified) → **approved automatically when all 8 checks pass (D-124)**, otherwise owner review in ad13 (approve, or refuse only for safety or policy: fake or scam, illegal, misleading, payout not verified); a slot not reviewed before its day starts doesn't run and that day's Featured price is refunded (D-119) → active / scheduled / ended in fe4. **A refused slot gets the Featured price back without fees** (the Payment fee is not refunded). Paid placements are always labelled **"Featured"** (never "Sponsored"). Unused days are refunded if the event is cancelled or an auto-approved slot is removed (D-131), Featured price only.

**Tickets**
- **Rotating QR** (changes every 30 seconds; **each ticket has its own Ed25519 key pair**: the buyer's phone signs the time slot, gate packs hold only public keys, D-156), works **offline once opened**, plus an 8-character **backup code** (hidden behind "Show backup code"). **30 seconds only: there is no 15-second mode (D-123).** Rotating is the default; organisers can switch an event to **Fixed QR** for small, low-risk events (off by default, m18, D-150).
- **Wallet backup pass, per platform (D-96):** iPhone shows "Add to Apple Wallet", Android shows "Add to Google Wallet" (s06a, s07a, w1a → gw1); desktop shows "Send the Wallet pass to my phone". **Apple Wallet backup pass**: a **fixed, single-use** backup QR. First scan admits; later scans show "Already scanned" with the holder's name and phone. Organiser switch **"Allow Wallet backup QR"**, on by default; turning it off affects only new passes, and **passes already added keep working**. Google Wallet button stays in the ticket email.
- **t127u fix pass (30 Nov 2026, owner t130u, D-92 to D-108):** sign-in returns to the page it started from (a5 only when started from the avatar menu); closing checkout keeps the hold until its timer ends (b1h); footer "Delete my data" leads to account deletion (da1, signing in first); footer "Report an event" opens a report form (rp2). Event page has **Lineup** and **Good to know** blocks, and two related rows: **"More from {organiser}"** (max 4) and **"More like this in {city}"** (max 6, next 30 days, max 2 per organiser, at most one labelled Featured card in slot 2), hidden when empty, never personalised, below the details (moved up on sold-out, ended and cancelled pages). No Follow. New organiser tools: **share kit** (short link myticket.gh/s/{code} + printable QR poster), **events over several days with day passes** (one QR, scanned once per day it covers), **promoter tracking links** (?p=code, last link opened within 7 days gets the sale, promoters see no buyer data). Scanner, verdict, live-ticket, toast and third-party mock screens keep one fixed theme in light and dark (D-92). ɛ/ɔ in titles fall back from Syne to Inter (no font change).
- **Ticket transfer** to a friend at launch: free, no resale price, **closes 1 hour before** the event. The old QR stops working; the friend gets a new one. The sender can cancel while it is unclaimed (t6); an unclaimed transfer comes back automatically at the cut-off (t7); one claim deadline everywhere (D-114).
- **Crew of 4** (squad tier): each person gets their own QR.
- **Waitlist**: when a spot opens, the next person has **1 hour to pay**.
- **Log out keeps offline tickets** on the phone.
- **Find my tickets** sends the 6-digit code by **WhatsApp or email** (no SMS).

**Date changes (owner decision, 29 Nov)**
- When an organiser moves the date, **each buyer chooses**: keep the ticket for the new date, **or** get the **ticket price back** if they ask **within 14 days of the date change**. Fees are non-refundable. Doing nothing = keep. Refunds come out of the organiser's payouts. Screens: md1, em5, pp1–pp3, oe3, ev4, m13, lg3.

**Accounts**
- Sign-in (D-86): **Google**, then **email 6-digit code** (Resend; the email also has a one-click Sign in button), then **WhatsApp code** (a2w, "Use WhatsApp instead"); a **passkey** only when the device supports it (never a main button, never "Face ID" wording); **password** (and the passkey) under "More options" (a2b).
- A **phone number is required** at sign-up and is **checked with a WhatsApp code** (a3 → a3v, wrong code a3ve, D-111, D-137). **No SMS anywhere.**
- **Confirm it's you** (D-87, sx1): payout change, email change, cancel or refund, account delete, co-hosts and gate staff. Payout change and cancelling an event need an **email code or passkey, never a WhatsApp code alone** (D-111). Adding a passkey, setting or changing a password, or removing a sign-in method also needs Confirm it's you (sx1p, a9r) plus an email and WhatsApp alert (em8) (D-112); adding a passkey within 10 minutes of signing in skips the code (D-136); the email code can't be removed (D-137). Email change per D-91.
- **Guest checkout** is allowed, with a "save these tickets to an account" prompt afterwards.

**Organisers and money**
- **Payouts: hold, then Transfer (D-144 to D-149, owner t166u/t168u)**: every paid order goes to **My Ticket's own Paystack main account** (plan as a **Registered Business**: manual payout, Transfers, D-148). Organisers are paid by **Paystack Transfer 72 hours after the event ends** when nothing is open (no report, refund request, dispute, freeze, debt or pending payout-account change, D-145). One Transfer per organiser per event; batching uses default limits **GH¢50,000** per transfer, **GH¢250,000** per hour, **GH¢500,000** per day — **unverified, pending Paystack (D-168)**; load from env (`PAYSTACK_TRANSFER_MAX_PESOWAS`, `PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS`, `PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS`), not hardcoded (D-146). My Ticket pays the GH¢1 MoMo / GH¢8 bank fee (D-146). Refunds come from held money before release; after release they become organiser debt, taken only from money released after another event ends cleanly (never from money held for an upcoming event) or paid by MoMo / payment link (D-147, D-159). **Buyer MoMo refunds:** up to **14 working days** (D-169); Paystack MoMo network **3–5 working days once sent** — internal/support only (D-168). **Next-day split to subaccounts is a dormant switch** (`SPLIT_ENABLED=false`, `payout_mode`), with hidden "split mode" screen states and tests in both modes (D-149). Open: lawyer on holding money (BoG Notice No. 43; Act 987); 72-hour hold sign-off (D-168). Collect-and-Transfer confirmed (D-168). **Payout release stays off for live** until legal review (D-144, §16 #19).
- **Caps:** **GH¢3,000** total sales **across all events** (D-151) until the organiser's **first clean event** (ended, not cancelled, no open refund or dispute 72 hours after it ends), then **GH¢10,000 per event**. At the cap, buyers see "Sales paused" and can join the waitlist.
- Organisers verify with **Ghana Card**; the payout account name must match.
- Organisers can **request a higher sales limit** (lr1 → lr2); the owner approves or declines in admin (ad8), within 1 working day. Raises above GH¢10,000 always need the owner's approval, even after a support role exists.
- Organiser **daily sales email is on by default** (only on days with sales).
- **Not going** on the guest list is for free tickets only; paid tickets aren't refunded for a change of mind (transfer instead).
- See "Decided t133u–t141u" below for payout holds, caps with holds, late payments, refunds in progress, co-hosts, organiser privacy and the automatic admin rules.

**Legal and data**
- **Payment records are kept 6 years** after account deletion (tax law); everything else is deleted.
- Legal pages (Terms, Privacy, Refund policy, Cookies) stay **"Draft · needs legal review"** until a lawyer reviews them before launch.

**Admin (internal)**
- Admin is **owner only at launch** (Outer Space): ad1 accepts only the owner's account. A **support role comes later** (ad12 shows it as "Later": can check documents, handle reports, resend tickets, prepare raises up to GH¢10,000; can't release payouts, approve bigger raises, freeze organisers or add staff). Big limit raises need the owner.
- Admin screens (ad1–ad14): Google + passkey sign-in, owner-only allow-list, organiser verification, event moderation (pause/freeze), payouts and holds, refunds and disputes, limit requests, featured slots calendar (ad9) and featured review (ad13, approve or refuse and refund), users and blocks, read-only audit log, new-event flags (ad5f), refund safety stop (ad7w) and **Automatic rules (ad14)**. Every admin action is logged; PII masked until a record is opened. Automatic actions are logged as "System" (D-133).

**Gate lock (decided v12)**
- After 5 wrong typed backup codes, code entry on that scanner locks for **5 minutes** (sc6), even offline. QR scanning is **never** locked. The organiser is alerted and the **event owner** (not co-hosts, D-138) can **unlock sooner** from the alert or from m10 (sc7); the scanner then gets 5 new tries (sc8). Every lock and unlock is logged.

**v13.1 decisions (owner, 29 Nov)**
- **Date-change limit (D-85):** max 2 date changes per event; each new date within 90 days of announcing the change; past either limit = event cancelled, buyers get the ticket price back (fees non-refundable). Each change keeps the 14-day keep-or-refund choice. UI: m13/md1 show "Date changes left: N of 2", md1 picker blocks dates beyond 90 days, md2 blocked state offers Cancel event (m14). Enforce both limits server-side (count stored per event; reject a third change; refunds via the cancel path).
- **Featured slots per day: 3 for each placement** (Accra homepage 3; top of a category 3 per category per city; all 4 cities 3). Each city's Featured row shows at most 3 a day and all-4-cities slots count toward it, so Accra homepage stock for a day = 3 minus all-4-cities sold that day; full days can't be picked (enforce in the booking transaction to avoid overselling).
- **Featured date picker (p1):** month calendar per placement. Open days normal; 1–2 spots left show "N left"; full days greyed, crossed out, "Full", not tappable (aria-disabled, not focusable as a choice); days after the event dimmed. Quick picks (3 / 7 days / until event) can't cross a full day. Availability comes from the server and is re-checked at payment so a day that fills mid-checkout is refused before charging.
- **Admin (ad3–ad13) and legal pages (lg1–lg3, ck1) have their own back arrow**: admin back to ad2 (ad4 to ad3), legal back to the previous screen (d1 when opened directly).
- **Continue with Google** signs in and signs up: a **new account goes to a3** (finish profile + phone), a **returning user goes straight in** (a5, or back to where they were).
- **Tablet and desktop use the wide Luma-style layout** on every screen, never a centred phone column: phone <768 as drawn; tablet 768–1023 top nav, content 720, 2-column lists, sheets become centred dialogs; desktop 1024+ top nav, content 960 (1200 organiser/admin), main + 360 side panel. The first wide drawings (d2, e1, wd1–wd5) are archived (D-104); the `<id>-dt` desktop frames replace them and are the source of truth at 768+; rule rs1.
- **Theme: light by default; dark follows the system setting.** An **Appearance** setting in Account settings (a9 → ap1) offers **System / Light / Dark**, **System by default**; the choice is saved on the device (localStorage) and on the account when signed in. Dark tokens in `tokens.css`/`tokens.json`; dark variants d1-dk, b1-dk, s04-dk, s07-dk, a6-dk, m0-dk, a9-dk, ap1-dk. Set `theme-color` for both.
- **Changing phone number is allowed** with **two checks**: a 6-digit **WhatsApp code to the new number** (ph2) and then an **email code** (ph3); tickets, the WhatsApp chat and Find my tickets move to the new number and the old number is told (ph1–ph4). Name (nm1) and password (pwd1) are editable from a9.
- **Coupons on the web checkout** (s04 → s04c applied, s04d wrong / expired / used up) and in WhatsApp (wa7 → wa7b).
- **Standard states on every screen** (st1–st3): skeleton loading, generic error with Try again (nothing charged), empty state with one action (m1, m3, m8, me1, me2, rp1, admin queues), offline/cached banner for organiser screens, busy/disabled Pay button (one tap only), inline field errors, toasts (`role=status`).
- **Wrong or expired codes** (cx1 a2, cx2 fm2, cx3 t4b; ph2/ph3 use cx1). **Ticket states** (tk1 sending closed, tk2 sent away, tk3 refunded/cancelled, tk4 ended, tk5 mixed list, tk6 open once with signal). **m0c** cancelled event.
- **Timers warn and extend** (tw1/tw2, wa18): 10-minute hold warns at 2 minutes and can add 5 minutes once; 3-minute MoMo prompt offers resend; 1-hour waitlist offer reminds at 15 minutes; 5-minute gate lock can be extended.
- **iPhone Safari baseline** (ax2): `viewport-fit=cover`, safe-area insets, `100dvh`, 16px inputs, `theme-color`, no tap highlight, `:active` states, `overscroll-behavior: contain` on sheets, `inputmode=numeric` + `autocomplete=one-time-code` on code fields. Help sits in the same place; sheets trap focus and return it; sticky bars never cover a focused field.
- **Back rule:** back = previous screen in history; closing a sheet = its parent; deep links with no history fall back to the named screen (s07 guest → fm1, signed in → a6; after Pay by link from WhatsApp, s06 offers no back to the chat).
- WhatsApp: **link buttons (cta_url, exactly one URL) and reply buttons (up to 3) go in separate messages**; all prices all-in; free claiming is free (the GH¢0.50 add-on covers only messages we send first); English only; organiser alerts by WhatsApp + email, no web push. One placeholder number everywhere: +233 30 000 0000.

**WhatsApp ticket buying (decided v13, in for launch)**
- Buyers can buy in the My Ticket WhatsApp chat as guests (no account), Aya Tickets style, with reply buttons and short lists only (no WhatsApp Flows yet). Ways in: "Get tickets on WhatsApp" on b1 (deep link with the event code, e.g. SUNSET19), or messaging the number / typing an event code or name (wa2, wa17).
- Steps: event → date (only if 2+) → ticket type → quantity 1–10 → review with the all-in price (6% + GH¢1.50 per ticket plus Paystack 1.95%, same number as the website) → Pay (wa1–wa6). Coupons and an optional email in chat (wa7). Free events use Confirm instead of Pay (wa13).
- Payment: confirm the MoMo number (default: the chat number) and network MTN / Telecel / AT Money (always "AT Money", never "AirtelTigo", D-143), then a Paystack MoMo Charge push prompt; buyer has 180 s to approve; "Pay by link" falls back to web checkout s04 (wa8, wa9). Timeout, declined, not enough money and the 10-minute hold expiring all say "No money has been taken so far" (D-110; a late approval still gives the tickets, or the ticket price back if sold out, wa19) and offer Try again / Another number / Pay by link / Start again (wa11, wa12).
- Tickets are issued **only after the Paystack webhook signature is verified and the transaction is re-checked** with Paystack; then the QR ticket image + link arrive in chat, plus email if given (wa10). The phone number links the tickets to Find my tickets.
- Also: sold out → waitlist (offer as wo3), sales paused, TICKETS resend (wa15), HELP with a **separate** support number (placeholder) and STOP/START (wa16), "website only" when the organiser turns WhatsApp sales off (wm1, per event, **on by default**, reached from m0).
- Anti-fraud line in chat: pay only in the official My Ticket chat; we never ask for screenshots or your PIN; links only on myticket.gh. Limits: max 10 tickets per order and per phone per event; rate-limit per phone.
- Technical notes: My Ticket has its **own** Meta app and WhatsApp Business Account (Meta test number for now, set up by the owner; never SokoChat's). Secret names only, values never in code, chat or logs: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_TEST_ALLOWLIST`. Webhook: GET verify-token handshake; POST checks `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with the app secret) and **fails closed** (no secret or bad signature = reject). Incoming messages go to an inbox table; replies to an outbox sent by a pg_cron minute worker with leases, retries and stored errors; idempotent on message id. Free-form replies only inside the 24-hour window; outside it, Utility templates, which are submitted to Meta only after the production domain exists (link buttons lock to one domain). Test number only reaches allowlisted phones. Confirm with Paystack that our account can use MoMo Charge.

**Decided t174u (1 Dec 2026, D-156 to D-167; local in `/workspace/my-ticket/docs-t168/`, not pushed)**
- QR: per-ticket key pair; whoever holds the unguessable link (`/c/{reference}` or `/pass/{token}`) gets the private key, with no sign-in, and the ciphertext lives in `ticket_secrets` rather than on `tickets`; forwarding the link forwards the ticket until the gate marks it used on the first scan (D-156). Gate packs hold public keys only, are encrypted with a key made on the gate device, and wipe 24 h after the event. No 6-digit number on the pass; no "hide QR until 4 h" at launch.
- **Transfer safety (D-157):** Paystack transfer approval URL (200 only when reference, amount, recipient and organiser match a `scheduled` row in `payout_transfers`; anything else 400 + owner alert; endpoint down = blocked); per-transfer and daily caps; verified recipients only; daily email of every Transfer to the owner; live key never in staging or agent reach; no IP whitelist for now (Workers have no fixed IPs).
- Release also waits for closed refund and date-change windows and **QR check-ins ≥ 30% of tickets sold** (QR scans only), otherwise owner review (D-158). No double payouts: row lock, one reference per attempt, retry only after verify shows failed/reversed.
- Debt is taken only from **released** money, never from money held for an upcoming event (D-159; db1–db3, oe5, ad15). Reserve 1% of ticket value; card part held 14 days for organisers without 3 clean paid events (D-160). Clean event = GH¢500 paid + 20 QR check-ins; free events never count (D-161).
- Duplicate charges refunded in full, fees included (D-162). Workers Paid from staging (D-163). Apple/Google Wallet accounts at launch, Apple about US$99/yr, `sharingProhibited` (D-164). Refunds "within 14 working days for Mobile Money (D-169)" (D-165). Designs in the repo `design/` folder (D-166). Other approved fixes in D-167 (single-use link for refund details, fee line above Pay, Fixed QR locks once sales start, poster not QR in WhatsApp, every buyer nudged on the day, sign-in link rules, "If we have tickets, we've sent a code", name limits).

**Decided t158u–t168u (1 Dec 2026, D-144 to D-155; local draft in `/workspace/my-ticket/docs-t168/`, not pushed)**
- Payouts as above (D-144 to D-149). Fixed QR optional on m18, rotating default (D-150). GH¢3,000 limit in total across all events (D-151). Crew of 4 = four tickets, booking fee per person (D-152). Refunds only for a cancellation or a date change the buyer can't attend, ticket price only, no 48-hour option (D-153). No "VIP Table (4)": VIP is a normal ticket type (D-154). "Name on ticket" asked on web checkout and in WhatsApp (D-155; drawn t169u: field on s04, s04x, tw1, tw2 and desktop twins, WhatsApp step wa20, also for free claims before wa13).

**Decided t133u–t146u (30 Nov 2026, D-109 to D-143; spec draft in `spec-update-v12/`)**
- **Payout timing (D-109, method per D-144):** money sits in My Ticket's main account (manual payout); the backend sends a Transfer when it is due (D-145). Holds just mean no Transfer yet. Refunds use held money first; anything already paid out becomes organiser debt (D-147). *Paystack collect-and-Transfer confirmed (D-168); lawyer review and 72-hour hold sign-off still open.*
- **One payment at a time (D-110):** one order per hold (idempotency key); a second tap shows s05g, "still checking" s05c. A late approval issues the ticket if stock and cap allow (s06L), otherwise the ticket price is refunded (s06R, em6, wa19); a second successful charge is refunded in full, fees included (em7, D-162). Otherwise fees are never refunded.
- **Sales caps (D-121):** paid ticket prices plus live holds across all the organiser's events, checked inside the hold transaction; an order that would cross the cap is refused before charging (s04x); all events pause at the cap; only late payments can exceed it and that money is held.
- **Events over several days (D-113):** no Wallet backup QR on multi-day passes (s07m); a "day" is the session window; a pass is sold out when any covered day is full. *To confirm:* transfer cut-off before the first covered session and the per-day refund share.
- **Free tickets (D-115, D-116, D-134):** GH¢ 0 tickets (guest list m8g, 100%-off coupons m4z) count as free tickets and pay no fees; a discount never exceeds the price; packs can be bought after publishing (fp1), with "Free tickets running out" on m0f and s10f once 90 of the free 100 are used (D-142).
- **Co-hosts (D-117, D-138):** can edit details, manage guests and check-in, make coupons up to 50% off and scan. Owner only: move the date, cancel, Featured, payouts, ticket prices, visibility, WhatsApp sales, unlocking a locked scanner (m10r).
- **Organiser privacy (D-118, D-139):** organisers and co-hosts see only each buyer's **name and ticket type**, never phone or email, and never the backup code. Guest-list download (m8d) = Name, Ticket type, Checked in only. Gate staff keep name search and the last 4 phone digits on verdicts.
- **Gate staff (D-120):** a personal, revocable link plus a 6-digit code sent on first open (sc0); the gate pack is bound to that phone; no account needed.
- **Refunds (D-122, D-130, D-135, D-141):** ticket price only, always. If a cancellation would leave the organiser owing more than GH¢ 2,000 or needs more than our Paystack balance, the held part is refunded at once and the rest waits for the owner: "Refund in progress" for the organiser (rp1w), admin (ad7w) and buyer (tk7). Buyer MoMo refund copy: up to 14 working days (D-169); tk7 while waiting says within 14 working days after approval. Paystack network leg 3–5 once sent (D-168). Card timing open.
- **Automatic admin rules (D-124 to D-133, ad14):** Featured approved when all 8 checks pass; OpenAI moderation of text and posters (D-125); Ghana Card checked by hand, payout name matched automatically (D-126); raises up to GH¢ 10,000 automatic when checks pass; all money is held until release anyway (D-127, D-145); new events publish at once, flags hold payouts and block Featured (D-128, ad5f); report thresholds hold payouts or pause sales (D-129); the 24-hour payout-change hold ends by itself when names match and nothing is flagged (D-132). Rules only approve or hold, never refuse, freeze, cancel or move money; each is logged as "System"; turning a rule off asks for the owner's passkey (D-133). The GH¢ 15,000 hand-check is dropped.
- **Removed (t138u):** the organiser "Messages" nav item on desktop (deferred feature).

**Hosting (decided 29 Nov, owner t104u): Cloudflare, not Vercel**
- Host the Next.js PWA on **Cloudflare Workers** via the OpenNext Cloudflare adapter (or vinext if it fits better); static assets on Workers Static Assets. Reason: Vercel's free account is paused until 29 Dec 2026 and Vercel Hobby forbids commercial use. Use the installed skills `nextjs-on-cloudflare`, `wrangler` and `workers-best-practices`.
- Environments: local, **preview/staging on Cloudflare** (preview deployments / a staging Worker), production locked. No production deploy without the owner's explicit approval.
- Secrets live as **Cloudflare Worker secrets** (names only, set with wrangler or the dashboard, never in code, chat or logs), e.g. `PAYSTACK_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `TICKET_SIGNING_PRIVATE_KEY`, `CRON_SECRET` and the `WHATSAPP_*` names. Non-secret config in `wrangler.jsonc` vars.
- Scheduled jobs: the outbox/minute worker stays on **pg_cron + pg_net** in Supabase; use **Cloudflare Cron Triggers** only where a job must run in the Worker. No Vercel cron.
- Unchanged: Supabase (Postgres, auth, RLS), Paystack, Resend, PostHog, Sentry, Turnstile.

**Support contacts**
- The WhatsApp support number and the help/press/privacy emails are **placeholders** (marked PLACEHOLDER on hp1/ct1) until the owner sends the real ones. Don't invent them.

**Product rules**
- Removed: "Selling fast" badge, category Follow, extra emails in settings.
- Defer list (not for launch): interests onboarding (o2), drag-to-reorder, per-gate scanner options (m17 + s13d), registration questions (m6/m7), message the host (b4), host Follow and follower counts (b10) and blast messages (m12). In v11 the entry points for b4, b10 Follow, m17/s13d and p1 were removed; in v12 the rest were hidden too: o1 is one step and Continue goes to d1 (no o2), the m0 "Registration questions" and "Send a message to guests" rows are gone, checkout never shows m7, and m1/m10 have no drag handles. The frames stay for later; don't build them. Move date (m13 → md1) is **in** for launch. Coupons stay in.
- Design system: Paper #F7F2EA, Sand #EDE5D6, Line #DCD2C0, Ink #16120E, Muted #6E6457, Ember #D9441E, Ember Deep #B93A19, Gold #F0B323, Forest #0E5A3A; fonts Syne, Inter, JetBrains Mono; placeholder grey #786D5F; pure black scanner.

## Security and working rules (apply to every agent, always)
1. **Never put secret values in chat**, code, commits, logs or docs. Write only the *names* of secrets.
2. **Never touch Supabase prod.** Only the **Supabase staging project (London)**.
3. **Never promote to production** (Cloudflare production Worker, Supabase, Paystack live keys, the real WhatsApp number) without the owner's explicit written approval, given through the PM.
4. **"stop" means stop everything**, at once, for every agent.
5. **Propose before acting.** Write the plan, get the PM's go (with the owner's approval), then act.
6. **No external messages** (email, WhatsApp, Slack, posts, tickets, PR comments to outsiders) without the owner's approval.
7. No PII (phones, emails, Ghana Card numbers) in telemetry or logs. Sample data is always labelled "Example".
8. Low usage: keep runs short, batch questions, don't leave background jobs running.

## The team (7 agents) and handoffs
| # | Agent | Hands to |
|---|---|---|
| 00 | PM (Events & Ticketing App) | Everyone: tasks, gates, owner approvals |
| 01 | Architect | Writes `specs/NNN-*.md` → PM → owner approves → 04 writes failing tests → 02/03 build |
| 02 | Backend & payments | Implements against approved spec + 04's tests → 05 review → PM |
| 03 | Frontend & scanner | Builds screens from v13.1 with 06's components → 04 e2e → 05 review → PM |
| 04 | Testing | Writes tests first and runs break-it drills; never edits app code |
| 05 | Security reviewer | Read-only; BLOCKER / HIGH / NIT findings to PM |
| 06 | Design system | Tokens + components + Figma; hands components to 03 |

Order per feature: **01 spec → owner approves → 06 components (if new) → 04 failing tests → 02 backend + 03 frontend → 04 drills → 05 review → PM → owner looks on iPhone → merge to staging.**

## Phase plan (from the spec's build slices; PM confirms scope with the owner before each phase)
| Phase | What | Done when |
|---|---|---|
| **0 Foundations** | Repo layout, CI, environments (local, staging, prod locked), design tokens and core components, auth for all roles, base tables with RLS + RLS tests, inbox/outbox + pg_cron minute worker, PostHog/Sentry (no PII), rate limits | CI green; RLS tests prove one organiser can't read another's rows; the minute job runs on staging; the design-system page renders on an iPhone |
| **1 Event page + MoMo checkout** | c1 create/publish, b1 event page and states, WhatsApp buying in chat (wa1–wa20, wm1; same holds, prices and verify-before-issue), s03–s06 checkout (MoMo first, card) with s05g, s05c, s06L, s06R, s04x (D-110, D-121), holds with row locks, paid only after verified webhook + verify call, Crew of 4, coupons, free events + packs, discovery (d1, search, empty states), receipts (rc1), public pages (pr1, fq1, ct1, ck1, gs1, hp1, lg1–lg3) | Same all-in number everywhere (GH¢250 → GH¢271.80); no oversell in a 50-buyers-for-5-tickets test; lost webhook recovered within 5 min |
| **2 Signed QR tickets** | s07 rotating QR, backup code, offline save, email (Resend) + WhatsApp delivery via outbox, Find my tickets (code by WhatsApp or email), transfer (closes 1h before) incl. t4b claim code, Apple + Google Wallet backup passes (w2, gw1), multi-ticket, waitlist offer (1h) | One paid ticket = one ticket row; tampered or old codes fail; pass works in airplane mode; ticket delivered within 1 minute |
| **3 Offline gate scanner** | Staff links plus 6-digit code (sc0, D-120), gate pack download, camera scan, verdicts, backup-code keypad (sc5) with 5-try, 5-minute lock (sc6), organiser unlock (sc7, sc8), QR never locked, find by name, offline storage + sync | Valid ticket green in under 1 s offline; duplicates amber; sync uploads with no duplicates |
| **4 Payouts, caps and refunds** | Get paid (Ghana Card, Transfer recipient), held payouts released by Transfer 72 hours after the event (release job, Transfer batching within limits, transfer webhooks, Transfer safety per D-157, debt recovery only from released money per D-159, hold-mode screens po3, db1–db3, oe4, oe5, ad15), dormant next-day split behind a flag with tests in both modes, GH¢3,000 (total) → GH¢10,000 caps + limit requests (lm1, lr1, lr2), money ledger, cancel → refund ticket price only (rp1), date change keep-or-refund within 14 days (md1, em5, pp1–pp3, oe3), payout history (me2), refund safety stop and "Refund in progress" (rp1w, ad7w, tk7), admin ad1–ad14 incl. automatic rules (ad14) | Ledger balances to 0 pesewas vs Paystack; cancel three times = one refund batch; caps enforced and shown |
| **Gate before real money** | Business registration, Paystack registered business, lawyer review of Terms/Privacy, DPC registration, all break-it drills pass on staging, independent security review with no open Critical/High, owner tests on iPhone, owner's written go | Owner approves production |

## Open questions (PM asks the owner; do not decide them yourself)
- The real WhatsApp support number and email addresses (still placeholders on hp1/ct1 and wa16).
- WhatsApp buying: Paystack MoMo Charge access on our account; the real My Ticket WhatsApp number and display name; Meta business verification (after the registration certificate); template wording.
- When to add the support role, and the exact GH¢ line for a "big" limit raise (GH¢10,000 on the board).
- Pushing the t168–t174 local spec and the `design/` folder (staged in `/workspace/my-ticket/repo-stage-t174/`) to PR #1 needs the owner's yes; merge only on "merge".
- Owner to confirm: who applies the freeze after 14 days of unpaid debt (D-147 says automatic, D-133 says freezes are person-only; screens show the owner); a minimum for bank payouts (N5); the fee on a debt pay-back (db3 "to confirm").
- Legal pages stay drafts until legal review, incl. keeping fees on late and duplicate payments (D-122).
- Lawyer (D-144): can My Ticket hold organisers' ticket money in its own Paystack account until after the event, and does that need a Bank of Ghana licence (Notice No. 43 of 6 Nov 2026; Act 987)? Real money waits for this answer.
- Accountant: in hold mode, does the full ticket money count towards My Ticket's VAT turnover, or only the booking fees?
- Paystack to confirm: collecting for organisers into the main account and paying them by Transfer; API Transfers (OTP off with the approval URL on, D-157) and higher Transfer tiers; Transfers in test mode for GHS; MoMo refunds to the same wallet, MoMo account-name lookup, refund timing closed for MoMo buyer copy (D-169, up to 14 working days); Paystack network 3–5 once sent (D-168); card timing open; Telecel Cash and AT Money approval steps (uncertain).
- To confirm: multi-day transfer cut-off and per-day refund share (D-113); email-code limits (3 tries, resend after 60 s).
- Answered 30 Nov (t146u): the free-tickets warning shows from 90 of 100 (D-142); the network is called "AT Money" (D-143); the payment-logo badge "AT" in footers is still to confirm.
- Answered 29 Nov: date change = buyer chooses keep or refund within 14 days; limit requests yes; records 6 years; legal pages stay drafts until a lawyer reviews; daily email on by default; Find my tickets code by WhatsApp or email.
