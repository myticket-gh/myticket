# My Ticket: Master Spec v1

**Updated 1 Dec 2026** with the owner's locked decisions **D-38 to D-168** (Paystack Support alignment, D-168) (see [`DECISIONS.md`](./DECISIONS.md)); the t174u review fixes (D-156 to D-167) are folded in. Earlier on 29 Nov: D-38 to D-62 (fees, payouts, WhatsApp buying). 30 Nov: D-63 to D-143 (Cloudflare hosting, Featured, fee names, no 15-second QR, automatic admin rules, guest privacy, AT Money, and the rest).

**Date:** 28 November 2026 (Accra time)
**Status:** Draft for the owner's review. Nothing in this document has been built yet.
**Owner:** Outer Space
**Working name:** "My Ticket". Final name, domain and trademark are **deferred** (section 16.2).

> How to read this: Section 0 is the one-page summary. Everything after it is detail you can skim or skip. Where this spec disagrees with an older Drive document, **this spec wins** and the old value is listed in Appendix A.

---

## 0. One-page summary

**What it is.** My Ticket is a website (a *PWA*, which means it opens in the browser and can be added to the phone's home screen like an app) where anyone in Ghana can sell tickets to an event and anyone can buy one in under a minute with Mobile Money. Ghana first. Native iPhone and Android apps come later.

**Who it is for.**
- **Buyers** pay with MTN, Telecel or AT Money first, or a card. No account needed. They get a ticket they can open on their phone, even with no internet at the gate.
- **Organizers** (hosts) create an event page in about a minute, share the link on WhatsApp and Instagram, and watch sales and payouts in one place.
- **Gate staff** scan tickets with a black-screen scanner page that keeps working with no signal.
- **You and your team (admin)** review new organizers, freeze fraud, and handle refunds.

**How it makes money (locked).**
- **Paid tickets:** **6% + GH¢1.50 per paid ticket**, all-in; **email and WhatsApp included**; buyer also covers **Paystack 1.95%** inside the all-in price. Example: **GH¢100** ticket → fee **GH¢7.50** → Paystack on the total; organizer gets **GH¢100**.
- **Free events:** first **100** free; then **GH¢0.50 per ticket** in packs (**50/100/150/250 = GH¢25/50/75/125**). A free ticket claimed in the WhatsApp chat stays free (D-71).

**How money is kept safe (locked).**
- **Hold, then Transfer (D-144):** ticket money is collected into My Ticket's Paystack main account and paid to organisers **72 hours after the event ends** if nothing is open (D-145). **GH¢3,000** in total across all events until the organiser's **first clean event** (D-151), then **GH¢10,000** per event (higher limits on request; raises above **GH¢10,000** need the owner, D-47). Refund reserve from booking fees; organizers **liable** for refunds (D-147). Next-day split is a dormant switch (D-149).
- If the organizer cancels, buyers get the **ticket price back**; **fees are non-refundable** (D-41). **Date change:** each buyer chooses keep or refund (ticket price) within **14 days**; doing nothing means keep (D-42).

**How tickets are protected (locked).** Each ticket is a QR code that is digitally signed (Ed25519) and **changes every 30 seconds**, so a screenshot sent over WhatsApp stops working almost immediately. Buyers **open the ticket once online** before the event; after that the pass and rotating QR work **offline** from the PWA cache. Scanners verify signatures **offline in under 1 second**. Optional **Fixed QR** (off by default) allows a static, single-use QR for small low-risk events. Backup: 8-character code or name + phone at the gate. There is **no 15-second mode** (D-123). Confirmation **email via Resend** (not the live QR) plus WhatsApp when approved.

**How we build it.** One Next.js website on **Cloudflare Workers** (via **OpenNext**), one Supabase database (London) with a separate test copy, Paystack for payments, WhatsApp Cloud API for tickets and reminders, Cloudflare also for poster storage (R2) and bot protection (Turnstile). Roughly **free while building**, then about **US$25 a month** at launch (Supabase Pro), plus **Workers Paid about US$5/month** budgeted from staging (D-63, D-163). This is the same tested approach as SokoChat, adapted for tickets and moved off Vercel.

**Channels.** Event page and Mobile Money checkout on the web; **buy in the My Ticket WhatsApp chat too** (MoMo prompt, same all-in price) (D-56). **Launch cities:** Accra, Kumasi, Tema, Takoradi (D-54). **No SMS** at launch (D-53).

**Build order.**
1. Event page, web checkout, and **WhatsApp buying** (same holds and verify-before-issue path).
2. Signed QR tickets.
3. Offline scanner page.
4. Organizer payouts (held, then paid by Transfer after the event), sales limits, and refunds.

Wider squad features (duo and trio bundles), resale at face value, USSD (dial-a-code buying) and native apps come after one real event has worked from start to finish. **Crew of 4 is in for launch** as four separate tickets (D-152).

**Three things to know now.**
1. **The biggest risk is money and trust, not technology.** My Ticket **holds ticket money** in its own Paystack main account and pays organisers by **Transfer** after the event (D-144). Organiser subaccounts can't hold funds (Paystack support, 10 Nov 2026), so next-day split is only a dormant switch (D-149).
2. **Real money and a real WhatsApp number both wait for business registration** (company, Data Protection Commission registration, Paystack **Registered Business** with Transfers and manual payout; we plan as Registered now, D-148).
3. **Remaining decisions** are in section 16. Most Slice 1 blockers on fees and payouts are **closed** (D-38–D-49, D-56–D-62).

---

## 1. Vision and users

### 1.1 Vision

Make it as easy to sell tickets to a 30-person dinner in Osu as to a 30,000-person festival, with fair pricing buyers can trust and payouts organizers can count on.

### 1.2 What is wrong with ticketing in Ghana today (from our research)

| Problem | Evidence | What we do instead |
|---|---|---|
| High stacked fees | Ayatickets about 7.5% to 9% combined; Tix.africa 7.5% plus GH¢ 5 per ticket (that GH¢ 5 alone is 10% of a GH¢ 50 ticket) | **6% + GH¢1.50** per ticket plus Paystack (buyer pays all-in), shown **all-in**; transparent worked examples |
| Fees revealed late | Common on Eventbrite and Ticketmaster style checkouts | One all-in price shown on the tier itself |
| Screenshot-able tickets | Static QR codes get resold to many people | Signed QR that changes every 30 seconds (default); optional Fixed QR is single-use only |
| Confusing handoffs | Tidal Rave's "Get Tickets" button leaves the event page for a general box office showing a different event | Web checkout stays on the event page; **WhatsApp buying** uses the official My Ticket chat (D-56) |
| Hard-to-trust policies | Tidal Rave's policy says sales are final, only a partial refund even if the organizer cancels, a GH¢ 2,000 penalty if a ticket will not scan, and no backup way in | **Ticket price back** if the organizer cancels (fees non-refundable, D-41); backup code; staff can look a ticket up by name and phone |
| Fraud | Fake promoters, resold screenshots, forged payment alerts, gate collusion | Section 6.5 |

### 1.3 Users

**Launch cities (D-54):** Accra, Kumasi, Tema, Takoradi.

| User | What they want | What they must never be able to do |
|---|---|---|
| **Buyer** | Pick a ticket on the **website or WhatsApp**, pay with MoMo, get the ticket on **email and/or WhatsApp**, walk in | See anyone else's tickets or personal details |
| **Organizer** | Publish fast, share, see sales live, get paid on time, see who is coming | See other organizers' data; see another event's money |
| **Gate staff** | Scan quickly with a clear green/red/amber answer | See revenue, payouts, or buyer details beyond what the gate needs |
| **Admin (platform owner)** | Approve and verify organizers, freeze fraud, refund, see everything | Act without leaving a record of what was done |

### 1.4 Success for the first real event

One organizer sells tickets to a real event, buyers pay by MoMo, every buyer receives a working ticket, the gate scans everyone in (including a stretch with no internet), nobody is sold the same ticket twice, and the organizer is paid the correct amount at the correct time.

---

## 2. Locked decisions

These were decided with the owner on 28–29 November 2026. They override any older document. They are logged one by one in [`DECISIONS.md`](./DECISIONS.md) (through **D-167**).

### 2.1 Platform
- **Web app (PWA) first, native apps later.**
- The **scanner** starts as an offline black-screen page inside the web app. A native Expo scanner app comes later.

### 2.2 Fees
- **Paid tickets (D-38, D-39):** **6% + GH¢1.50 per paid ticket**, **all-in**; **email and WhatsApp included** in the platform fee; **Paystack 1.95%** paid by the buyer inside the all-in price. The organizer receives the listed ticket price.
- **Free events (D-40, D-71):** guest pays **GH¢0**. First **100** free tickets cost nothing for the organizer. **101+:** **GH¢0.50 per ticket**, bought in packs **50 / 100 / 150 / 250** (= **GH¢25 / 50 / 75 / 125**). A claim started in the WhatsApp chat is free (D-71). There is no GH¢0.50 WhatsApp add-on on that claim.
- Fees are calculated once in the database, in whole pesewas, with tests for the published formula.

### 2.3 Payouts (D-144 to D-147; D-49 superseded)
- **Hold, then Transfer (D-144, D-145):** paid 72 hours after the event ends if nothing is open; next-day split is dormant (D-149). New organiser **GH¢3,000** face-value sales **in total across all events** (D-151) until **one clean event**; then **GH¢10,000 per event**. Organisers **request higher limits** (answered within **1 working day**); raises above **GH¢10,000** need the **owner** (D-47). Refund reserve from platform fees; organiser refund liability.
- **My Ticket controls payout timing (D-109, method per D-144):** the main account is on manual payout; the backend sends a Transfer when money is due; held money simply gets no Transfer yet. Refunds use held money first, then become organiser debt (D-147).

### 2.4 Tickets and QR
- Ed25519-signed tickets. The visible code **rotates every 30 seconds**, generated **on-device** after the pass is opened once online and cached in the **PWA**. Works **offline** at the gate; scanners verify the signature **offline in under 1 second**.
- **8-character backup code**; gate staff can also look up **name + phone**.
- Organizer setting **Fixed QR** for small/low-risk events: **OFF by default**. When on, a static QR may work from a screenshot but is **single-use** (first scan wins; later scans show amber/red with original scan time).
- **Ticket email** on payment: **Resend** (free tier at launch). Magic link to the live pass, backup code, Add to Wallet—**no rotating QR in email**. Buyers are told to open the ticket once before leaving home. **Day-of reminder** by email and WhatsApp repeats that nudge.
- **Wallet backup QR (D-44):** Apple/Google Wallet passes carry a **fixed, single-use backup QR**; **on by default** per event; turning it off does not break passes already added. **Google Wallet kept.**
- **Transfers close 1 hour before event start (D-43).**

### 2.5 Stack
- One **Next.js (App Router)** app on **Cloudflare Workers** via the **OpenNext** Cloudflare adapter (D-63). Preview and staging deploys on Cloudflare; production only with the owner's approval.
- **Supabase** (London), a **staging** project and a **prod** project. Supabase login for every role. **Row-level security (RLS)** on every table, with automated tests that prove it. RLS means the database itself decides which rows each person may see, even if the website code has a bug.
- Ticket holds and money movements are done by **Postgres functions with row locks**. A row lock makes the database handle one buyer at a time on the last ticket, so two people can never get it. **No Redis.**
- **Inbox and outbox tables** with a **minute-by-minute worker** run by Supabase `pg_cron` and `pg_net`. **No Trigger.dev or Inngest.**
- **Paystack**, charged to **My Ticket's main account** (hold mode, D-144); organiser **Transfer recipients** for payouts; a subaccount per organiser only in the dormant split mode (D-149). A payment counts as paid only after the **webhook signature is checked** and a **server-to-server verify call** confirms it. Everything is **idempotent**, meaning that repeating a message by mistake never charges or issues twice.
- **Resend** for transactional email (ticket confirmation, reminders, refund notices). Free tier at launch; **Cloudflare Email Sending** is a possible later switch.
- **WhatsApp Cloud API directly from Meta** (not through a reseller) for ticket links, day-of and pre-event reminders, and organizer alerts. Since October 2026 utility messages are charged by Meta. A real sending number needs business registration.
- **Cloudflare:** R2 for posters, Turnstile (bot check) on checkout and free-ticket claims, DNS and registrar.
- **PostHog (EU)** and **Sentry** on free plans.
- **Rate limits** per action with a 429 "slow down" answer, plus **daily caps** on one-time codes and messages.
- **Costs:** about free while building. Cloudflare **Workers Paid about US$5/month from staging** (D-163) plus Supabase Pro US$25 at launch (D-63); Apple Developer about US$99 a year for Wallet passes (D-164).

### 2.6 Design
- Fonts: **Syne** (headlines), **Inter** (text), **JetBrains Mono** (prices, counters, codes).
- Colors: **Paper #F7F2EA**, **Ink #16120E**, **Ember #D9441E**, **Gold #F0B323**, **Forest #0E5A3A**.
- **Pure black** scanner screens. **No purple gradients. No glass or blur effects.**
- Prices are written like **GH¢ 250**. **Booking fee** (6% + GH¢1.50, includes email and WhatsApp) and **Payment fee** (1.95%) are the names used on every screen, receipt, email, legal page and admin view (D-93). Every event card shows the **all-in price** with decimals, plus "Prices include all fees" (D-94).
- **Layout (D-67):** wide Luma-style layout at **768+** for every screen. **Theme (D-68, D-69, D-92):** light by default, dark follows the system, Appearance setting System / Light / Dark. The gate scanner, scan verdicts, the live ticket, toasts, and drawings of other apps keep one look in light and dark. iPhone Safari is the baseline; accessibility rules in D-80. Fonts unchanged, with Inter fallback for ɛ/ɔ (D-106).
- Figma file: https://www.figma.com/design/AJNsqlKKJoUXt4C0KbZO57 — phone and desktop boards in v13.1. Every app screen has a full desktop frame at 1440 wide (`<id>-dt`) with the desktop header; 66 screens have no desktop frame on purpose (WhatsApp and email screens, scanner camera, wallet passes, iPhone tip, deferred). Board v13.1 at t174u: 502 frames (275 phone app screens, 209 desktop frames, 18 board items). **The local HTML board is the source of truth; Figma is behind until updated** (D-166). Desktop drawings use a single browser bar, one search box, "this device" wording, Wallet pass sent to the phone, and content-width buttons (D-90).

### 2.7 Product
- All-in pricing, guest checkout on **web and WhatsApp (D-56)**, **MoMo first** (MTN, Telecel, AT Money), then cards. **WhatsApp sales on/off per event, on by default (D-60).**
- **Launch cities:** Accra, Kumasi, Tema, Takoradi (D-54). **No SMS** at launch (D-53).
- **Find my tickets** code by **WhatsApp or email**, buyer's choice (D-52).
- **Organiser daily sales email on by default**, only on days with sales; can be turned off (D-51).
- **Featured is in for launch (D-64, D-65, D-81):** prices GH¢100 / 40 / 250 per day plus the Payment fee (Paystack 1.95%) on top, owner review; a refused slot gets the Featured price back without fees; unused days are refunded if the event is cancelled. 3 slots a day per placement; an all-4-cities slot counts toward each city's 3 (D-83). A slot not reviewed before its day starts does not run and the Featured price for that day is refunded, payment fee kept (D-119, D-122).
- **Deferred at launch (hidden, D-48; Featured removed from this list by D-64):** interests onboarding, registration questions, message all guests, drag to reorder, message the host, host Follow counts, per-gate scanner options and wrong-zone verdict.
- **English only at launch (D-73).**
- **Crew of 4 is in for launch (D-152):** sold as **four separate tickets**, each with its own QR, and the booking fee (6% + GH¢1.50) is charged **per person** (GH¢900 → GH¢979.09 all-in). Other squad bundles, **face-value resale** and **USSD** come later.
- Scams, cancellation and refund policy as in section 6.

### 2.8 Build order
1. Event page, web MoMo checkout, and WhatsApp buying. 2. Signed QR tickets. 3. Offline scanner page. 4. Organizer payouts (hold, then Transfer), sales limits, and refunds. Later: other squad bundles (Crew of 4 is in, D-152), resale, USSD, native apps.

### 2.9 How we work
Propose before building. Stacked pull requests (small changes that build on each other). The builder tests its own work, then a separate reviewer checks it. Fresh preview links for you to look at. Agents only touch the Supabase **staging** project. Nothing goes to production without your explicit approval. No secrets in chat. Budget GitHub Actions minutes and Cloudflare preview deploys. Lock the design system before building screens. Label all sample data. Details in section 12.

---

## 3. User journeys

All screens are designed phone-first (390 px wide) and tested on iPhone Safari first.

### 3.1 Buyer

1. **Gets a link** from a friend on WhatsApp or Instagram. The link preview shows poster, title, date, price and venue (an automatically made 1200 by 630 share card).
2. **Event page** (`/e/{slug}`): poster, date and time, venue with map pin, the host's name with a "Verified" badge if applicable, the tiers with **all-in prices** (for example "GH¢ 271.80" for a GH¢ 250 ticket), the refund rule in one plain sentence (the same for every event, D-153), and a bottom button "Get ticket" within thumb reach. No competing events are shown on a host's page.
3. **Picks a tier and quantity** (up to 10 per order by default).
4. **Checkout opens as a panel over the event page**, with no page reload and no account. Three fields only: **Name on ticket** (D-155), phone (+233 formatting for 024, 025, 053, 054, 055, 059 MTN; 020, 050 Telecel; 026, 027, 056, 057, 023 AT Money; the list is a hint only: the buyer always picks the network, which is never locked from the prefix, D-167/S26) and email. The name field uses `autocomplete="name"` and allows about 60 characters (N16). MoMo is shown first, cards second. **No registration-questions step at launch** (D-48).
5. **Tickets are held for 10 minutes** while the buyer pays, with a clear countdown.
6. **MoMo waiting screen.** The buyer stays on a calm waiting panel with a countdown and plain instructions for the buyer's network, with the **180-second** approval time shown as "about 3 minutes" (D-57). MTN: "Approve the prompt on your phone, or dial *170#, then My Wallet, then My Approvals." Telecel Cash and AT Money: their own steps (**uncertain:** Telecel Cash is reported as *110# then "Approve pending request", and Telecel may send a voucher or OTP instead; AT Money steps not found; confirm both with Paystack or on real phones before Slice 1). If the prompt times out: "Your MoMo prompt timed out. Tap to resend it. Your tickets are still held for 6 minutes."
7. **Success.** The ticket appears right away on the page. **Email via Resend** arrives within a minute: event details, a secure **magic link** to the live ticket, the **backup code**, and **Add to Wallet**. The email does **not** show the rotating QR; it tells the buyer to **open the ticket once before leaving home** so the pass caches for offline use. WhatsApp sends a short link when the business number is approved.
8. **Before the event.** Reminders at 24 hours and 2 hours before (email + WhatsApp when available). On **event day**, email and WhatsApp repeat the nudge to **every buyer**: open the ticket once while online (S27). After one online open, the pass and **on-device rotating QR** work offline (PWA cache).
9. **At the gate.** Opens the cached ticket, raises screen brightness, shows the rotating QR (or a **Fixed QR** if the organizer turned that on). Scanner verifies offline in under 1 second. If the screen is damaged, reads the 8-character backup code; gate staff can **search by name + phone**.
10. **If things go wrong.** If the event is cancelled the buyer gets the **ticket price back** (fees non-refundable, section 6.4, D-41). If the event **date changes**, each buyer chooses **keep or refund (ticket price)** within **14 days** of notice; **doing nothing means keep** (D-42). **Ticket transfers close 1 hour before the event starts** (D-43). **Names (S16):** an order of several tickets carries one "Name on ticket"; tickets 2..n show **"Guest of {name}"** until they are sent to a friend, and the friend types their own name when claiming (t4). The buyer can edit names until transfers close. If payment succeeded but no ticket arrived, **Find my tickets** sends a one-time code by **WhatsApp or email** (buyer's choice, D-52).

**WhatsApp buying (D-56–D-59, screens wa1–wa20).** Entry: **"Get tickets on WhatsApp"** on the event page (deep link with event code) or message the official My Ticket number / type an event code or name. Flow: event → date (if 2+) → ticket type → quantity **1–10** → **Name on ticket**, asked outright (wa20, D-155; paid and free; an empty, emoji-only or longer-than-60-character reply is asked again, N16) → review (same all-in price as the website) → **Pay** (or **Confirm** on free events, wa13). **MoMo:** confirm number (default the chat number) and network, then **Paystack MoMo Charge** (Paystack needs an email on every charge: when the buyer gave none, we use a stand-in address on our own domain agreed with Paystack, S25) (**180 s** to approve); network named **MTN / Telecel / AT Money** (D-143); pay-link fallback to web checkout (D-57). Tickets issue **only after webhook verify** (D-58). Chat also supports coupons, waitlist when sold out, sales paused, **TICKETS** resend, **HELP** (human support number), **STOP/START** reminders (D-59). Pay only in the **official My Ticket chat** (D-61).

**Free events** use the same page (and WhatsApp **Confirm** flow). The buyer claims a ticket with a confirmed phone number and a bot check. **Buyer pays GH¢0.** A claim started in the WhatsApp chat is free (D-71). Ticket arrives by **Resend email** and in-app QR by default. Organizer sees how many of the **100** free allowance tickets remain; beyond that they must **buy packs (50/100/150/250)** before registrations reopen. The dashboard shows **"Free tickets running out · Add a pack"** once **90 of the free 100** are used (D-142).

**Sign-in (D-86, D-97):** Google, then email code or one-click link, then WhatsApp code, then an optional passkey only when the device supports it; sign-in returns to where it started (event page, checkout with the hold kept, Saved), or the account menu only when sign-in started from the avatar. **Confirm it's you (D-87, D-111, D-112):** 6-digit code by email or WhatsApp, or passkey, for 10 minutes and one action (payout change, email change, cancel or refund, account delete, co-hosts and gate staff). Payout change and cancel event need an email code or passkey, never a WhatsApp code alone (D-111). Adding a passkey, setting or changing a password, or removing a sign-in method also needs Confirm it's you plus an alert (D-112); the check is skipped within 10 minutes of signing in **only** when that sign-in used Google, an email code or a passkey, never after a WhatsApp-code sign-in (D-136, S21). **Sign-in links (S30):** a one-click link opens a "Tap to sign in" page (a link checker that opens it doesn't use it up); tokens are single-use, at least 128 bits, sent with `Referrer-Policy: no-referrer`, and stripped from URLs before PostHog or Sentry see them. Phone is verified by WhatsApp code at sign-up (D-111). **Transfers (D-114):** the sender can cancel while unclaimed; unclaimed transfers auto-return at the 1-hour cut-off; one claim deadline. **GH¢ 0 tickets** (guest list, 100%-off coupons) are free tickets: they use the free 100 and pay no fees (D-115).

### 3.2 Organizer

1. **Signs up** with email or phone and creates an organizer profile (name, logo, WhatsApp contact).
2. **Creates an event in about 60 seconds** ("Gathering mode"): poster, title, date and time, end time, venue and map pin, one or more tiers (name, price, quantity), capacity, QR mode (**rotating by default**, optional **Fixed QR** for small, low-risk events, off by default, D-150), and **WhatsApp sales on/off (on by default, wm1, D-60)**. **No registration questions, message-all-guests, or drag-to-reorder at launch** (D-48). The event is a **draft** until published.
3. **Publishes and shares.** A link and a ready-made share card are generated.
4. **To collect money**, the organizer completes payout setup (MoMo or bank account, saved as a Paystack Transfer recipient). Ticket money is **held and paid out 72 hours after the event** (section 6.2, D-144, D-145), with **sales limits and limit requests**. **GH¢3,000** in total across all events until **one clean event**, then **GH¢10,000** per event; can **request a higher limit** (answered within one working day); raises above **GH¢10,000** need the owner. Before the first payout: **Ghana Card verification** (section 11.4). Free events above **100** registrations require **prepaid ticket packs** (section 6.1). **Daily sales email on by default**, only on days with sales (D-51).
5. **Dashboard** (five simple tabs, from our research):
   - **Overview:** tickets sold versus capacity, gross sales, the exact amount the organizer will receive, today's sales.
   - **Guests:** searchable list by name or ticket code, add a free (comp) ticket (owner only, S22), export a CSV with **Name, Ticket type and Checked in** only (D-118, D-139). Organisers and co-hosts see only each buyer's name and ticket type; never phone, email or the backup code.
   - **Marketing:** the link, the share card, a printable QR poster. (Promo codes, ambassador links and message blasts come later.)
   - **Money:** every pesewa explained: sales, fees, refunds, money held, payout date, payout history.
   - **Gate:** create scanner links for staff, see live check-in counts.
6. **Day of the event.** Opens the Gate tab, sends scanner links to staff by WhatsApp, watches check-ins.
7. **After the event.** The payout runs on schedule. The organizer receives a payout message with the amount and reference (email oe4 and WhatsApp). A failed Transfer shows on po3 with "Change payout account". If refunds after a payout leave money owed, the organiser sees db1 (money owed), db2 (sales paused), db3 (pay it back) and a freeze warning (oe5) (S10).
8. **If the event must change.** The organizer can **change the date** (buyers get keep-or-refund choice, D-42) or **cancel** (ticket-price refunds, D-41). See section 6.4. The organiser can **unlock a scanner** locked after too many wrong backup codes (D-46). **Date changes (D-85):** at most 2 per event, each new date within 90 days of announcing the change; past either limit the event is treated as cancelled and buyers get the ticket price back, fees non-refundable; each change keeps the 14-day keep-or-refund window (D-42).
- **Featured (D-64, D-81, D-83, D-84):** organiser can buy Featured slots (p1 date picker shows Open / N left / Full). **Co-hosts (D-117, D-138):** a co-host can edit details, see the guest list and check guests in, and make coupons up to 50%; **adding free guest-list tickets is owner-only** (S22, drawn on m10r), and edited event details go back through the new-event check; they cannot change ticket prices, visibility or WhatsApp sales, unlock the scanner, move the date, cancel, buy Featured, or touch payouts. Only the owner does those. **Free-ticket packs** can be bought after publishing (D-116). **Share kit** with a short link and a QR poster (D-101). Events over several days and day passes (D-102, D-113).

### 3.3 Gate staff

1. Receives a **personal, revocable scanner link** by WhatsApp, plus a **6-digit code on first open**; the pack is bound to the device; gate staff have **no account** (D-120). The link is for one event and one person, expires, and can be revoked by the organizer.
2. Opens the link on their phone. Taps **Download gate pack** while there is signal (ideally the day before). A green tick shows when the pack is ready.
3. The scanner shows a **pure black screen** with the camera. Each scan gives a full-screen answer: **green VALID**, **red INVALID**, **amber ALREADY SCANNED** (with time and gate). Zones are deferred (D-48), so there is no wrong-zone verdict at launch. Large tap targets (at least 56 px).
4. **Backup entry:** a keypad to type the **8-character code** (no look-alike characters). After **5 wrong codes**, **code entry locks for 5 minutes** on that scanner (works offline); **QR scanning is never locked** (D-46). The organiser is alerted and can **unlock sooner** (5 new tries); every lock and unlock is logged. Also **search by name or phone** for people who lost their phone, with a note that staff should ask for ID. After a valid backup code the scanner shows the holder's name and the last 4 digits of their phone (S19).
5. Gate staff see **counts and verdicts only**: no money, no payouts.
6. When signal returns, scans sync to the server automatically.

### 3.4 Admin (platform owner)

**Owner only at launch (D-47).** A **support role** comes later (documents, reports, resend tickets, prepare limit raises up to **GH¢10,000**; cannot release payouts, approve bigger raises, freeze organisers, or add staff). Raises above **GH¢10,000** always need the owner. Screens **ad1–ad15** (plus ad5f, ad7w).

1. **Organizer review queue:** new organizers, Ghana Card checks, payout-name matching, approve or reject.
2. **Event review queue:** new events go **live** and flagged ones are **held** (D-128). The old **GH¢ 15,000 hand-check** is dropped (D-133).
3. **Reports and a sales hold (D-195):** a visitor can report an event without signing in (scam, pay outside the app, didn't happen). The owner closes or dismisses each report. A separate manual sales hold blocks new checkouts and limit raises for that organiser or event and does not freeze payouts. A payout freeze still does not stop sales (D-188). Automatic report thresholds (D-129) are later and are not running.
4. **Cancel event** (the "kill switch"): revokes tickets and starts refunds for everyone. Needs a fresh passkey or one-time code and a written reason.
5. **Payouts:** see what is **waiting for the event to end**, scheduled to release, held for review, paid, or flagged, plus today's Transfer limit use (for example sales with no check-ins recorded 24 hours after the event). Automatic **24-hour hold release** (D-132).
6. **Audit log:** every admin action, **scanner lock, and scanner unlock** is recorded with who, what, when, and why (D-46, D-47). Automatic rules are logged as **"System"** and can be switched off in ad14 (D-133).
7. Admin sign-in is **Google plus passkey or security key**; authenticator app and printed recovery codes as backup; **no email or WhatsApp codes** (D-89). Admin accounts sit on an **owner allow-list** at launch.
8. **Automatic admin rules (D-124 to D-133)** can only **approve, hold or release**. They never refuse, freeze or cancel, and **never send money anywhere except an organiser's verified payout account** (D-133 as reworded t174u). The payout release (D-145) is one of these rules: ad14 lists it as "Payout release" with its own off switch, and a passkey-protected **"Pause all payouts"** switch stops every Transfer (S9). They cover: automatic Featured approval (8 checks, D-124); OpenAI moderation of text and posters (Privacy page lists it; reading text on posters comes later, D-125); Ghana Card by hand plus automatic name match (D-126); automatic limit raises up to GH¢10,000 (D-194, off by default until the owner switches the rule on; the D-127 checks must all pass or the request stays in ad8; nothing extra is held, all money is already held per D-145); refund safety stop at GH¢ 2,000 or our balance (D-130), shown as "Refund in progress" until sent (D-135, D-141).

---

## 4. MVP scope by slice

Each slice is a small, reviewable chunk that ends with something you can see and use on your iPhone. Every slice runs on **test keys and the staging database** until the "Gate before real money" in section 4.6 is passed.

### 4.0 Slice 0: Foundations (no features you can see yet)

A safe, empty, well-mapped project.

- Repo layout, branch protection, CI checks, stacked-PR flow.
- Environments: local, staging (Supabase staging plus Cloudflare preview/staging Worker), production (locked until approved).
- Design system (colors, fonts, buttons, tier rows, bottom sheet) locked **before** any screen.
- Login for all roles. Base database tables with RLS and the RLS test suite.
- Inbox, outbox and the minute worker (empty but running).
- Sentry and PostHog connected (consent first, no personal data).
- Rate-limit helper and error-message style (warm, plain English, never "Error 422").

**Done when:** CI is green; the RLS tests prove one organizer cannot read another's rows; a test job runs every minute on staging; the design system page renders on an iPhone.

### 4.1 Slice 1: Event page and Mobile Money checkout

**Includes:** organizer sign-up, create and publish an event (simple builder), public event page, guest **web** checkout, **WhatsApp buying** (chat state machine, MoMo Charge, pay-link fallback) on the same holds and verify-before-issue path (D-56–D-58), free-ticket claim, Paystack MoMo and card payment (test mode), ticket holds, "paid" only after verified, confirmation page, simple organizer sales view.

**Acceptance criteria**
1. An organizer can create and publish an event in under 2 minutes, and the event page loads at a shareable link with a correct share card.
2. Prices on the tier row, in the checkout panel, WhatsApp review, and on the confirmation all show the **same all-in number**. A **GH¢ 100** paid ticket shows the **D-38/D-39** formula (6% + GH¢1.50 + Paystack 1.95% on the total). A **GH¢ 250** ticket shows the same formula applied in pesewas; the organizer's share is exactly the ticket price.
3. A buyer can complete a MoMo payment as a guest with three fields (Name on ticket, email, WhatsApp number; D-155).
4. **No oversell:** in a test where 50 buyers try for the last 5 tickets at once, exactly 5 succeed.
5. A hold expires after 10 minutes and the tickets go back on sale.
6. **A payment is marked paid only** after the webhook signature is valid **and** a verify call to Paystack confirms the amount, currency and reference. A forged webhook gets a 401. A replayed webhook changes nothing.
7. If the webhook is lost, the payment is still found and completed within 5 minutes by the worker and by the page checking status.
8. A late payment that arrives after a hold expired either issues the ticket (if stock and the cap allow) or the **ticket price is refunded automatically; fees are non-refundable** (D-110, D-122). A duplicate successful charge is refunded **in full, fees included** (D-162). A payment that cannot be issued because the coupon is already used up is also refunded **in full, fees included** (D-171). Checkout copy: "No money has been taken so far." Closing checkout keeps the hold (D-98).
9. Free events can be claimed with a confirmed phone and the bot check. A per-phone limit applies.
10. The page works on iPhone Safari at 320 to 430 px wide; the initial checkout download stays under **150 KB** of JavaScript; no content is hidden behind a login.
11. All sample events and sample data are visibly labelled "Example".

### 4.2 Slice 2: Signed QR tickets

**Includes:** ticket issue after payment, signed QR with 30-second rotation (or Fixed QR when enabled), ticket page (the buyer's "pass"), backup code, **PWA offline cache** after one online open, **on-device** rotating QR generation, **Resend** confirmation email (magic link, backup code, Add to Wallet—no live QR in email), WhatsApp when a number is approved, day-of email + WhatsApp nudge, "Find my ticket".

**Acceptance criteria**
1. One paid ticket creates exactly one ticket row; a repeated webhook never creates a second.
2. Default: the ticket page shows a QR that **changes every 30 seconds** with a visible countdown ring (numbers in a fixed-width font so they do not jitter). **Fixed QR events:** static QR; first gate scan succeeds; a screenshot scanned later shows **amber ALREADY SCANNED** with the original scan time.
3. A tampered ticket (any field edited) fails signature checking. In rotating mode, a code copied from a screenshot older than the allowed window fails.
4. After **one online open**, the pass works in airplane mode: **PWA cache** holds what is needed; the **rotating QR is computed on-device** with no internet.
5. The 8-character backup code is in the confirmation email and on the pass behind **"Show backup code"** (never shown next to the live QR by default, S19). The characters avoid look-alikes (no 0/O, 1/I).
6. Within 1 minute of payment, **Resend** delivers email with event details, magic link, backup code, Add to Wallet, and copy that says to open the ticket once before leaving home (no rotating QR in the email). WhatsApp sends a link when approved.
7. The device clock offset is measured when the pass is opened online, so the on-device code is correct even if the phone clock is a few minutes wrong.
8. On event day, **every buyer** gets the same nudge by **email and WhatsApp** to open the pass (iPhone may delete saved site data, so "already cached" can't be trusted, S27).

### 4.3 Slice 3: Offline scanner page

**Includes:** gate staff links, gate pack download, camera scanning in the browser, verdict screens, backup-code entry, search by name or phone, offline check-in storage, sync, live counts for the organizer.

**Acceptance criteria**
1. A scanner link is for one event and one person, expires, and can be revoked. A revoked link stops working on the next sync and no longer downloads packs.
2. After downloading a gate pack, with the phone in airplane mode, a valid ticket scans **green in under 1 second** on a mid-range Android phone and on iPhone.
3. Wrong event, edited ticket, expired code and voided ticket all scan **red** with a plain reason.
4. The same ticket scanned twice on the same phone shows **amber ALREADY SCANNED** with the first scan time.
5. The same ticket scanned on two different phones while both are offline is **detected and flagged when they sync** (known limit, see 7.6). While online, the second phone is told immediately.
6. Entering the backup code works offline and is recorded as a "manual entry". Keypad uses **no look-alike characters**.
7. **Five wrong backup codes** in a row **locks code entry for 5 minutes** (works offline); **QR scan is never locked**. Organiser can **unlock sooner** (5 new tries); lock/unlock logged (D-46, screens **sc5–sc8**).
8. When signal returns, all scans upload without duplicates (running the upload twice changes nothing).
9. The scanner screen is pure black (#000000) with verdict colors readable in sunlight and in a dark club. Tap targets are at least 56 px.
10. The organizer's Gate tab shows the live checked-in count within about 10 seconds of a synced scan.
11. A valid backup code shows the holder's name and the last 4 digits of their phone so staff can check ID (S19).
12. The gate pack contains no private keys or secrets (D-156) and is wiped 24 hours after the event (N11).
13. Long names (60 characters, no spaces, non-Latin) wrap without clipping on s07, sc4 and m8 (N16).

### 4.4 Slice 4: Organizer payouts, sales limits and refunds

**Includes:** organizer verification (Ghana Card, payout name matching), held payouts paid by **Transfer** 72 hours after the event (D-144, D-145), **Transfer safety (D-157)**, **sales limits and limit requests (D-144, D-151)**, refund reserve accounting, money ledger, organizer Money tab, free-ticket **pack purchases**, event cancel and date change, automatic refunds per **D-41** and **D-42**, admin review queue.

**Acceptance criteria**
1. Paid tickets are charged to My Ticket's main account and held per event; the Money tab shows the held amount and the payout date (72 hours after the event, D-145).
2. **Sales limits (D-144, D-151):** **GH¢3,000** in total across all events until **one clean event**, then **GH¢10,000** per event; limit **requests** answered within **1 working day** (an automatic approval, when the owner has switched that rule on, is one way a request within GH¢10,000 is answered, D-194; an open report on any of that organiser's events, or a sales hold on the organiser or the event in the request, leaves it pending, D-195; the switch stays off by default); raises above **GH¢10,000** need the owner.
3. **Money always adds up:** every sale, fee, refund and payout is recorded as balanced entries (debits equal credits) in whole pesewas. A reconciliation report shows 0 difference.
4. Cancelling an event stops payouts, voids all tickets, and starts a refund of **ticket price** for every buyer (**fees non-refundable**, D-41). Pressing cancel three times creates exactly one batch of refunds.
5. Refunds go back to the buyer's original payment method for the **ticket price** (not fees, D-41).
6. A failed refund is flagged "needs attention" and is never lost silently (D-176). The **single-use myticket.gh link** and owner approval (D-167/S4) follow locked D-192. Slice 011 queued a notice with no link (D-179). 015b queues the link and does not send it. 016a adds a dedicated sender for that link notice, switched off until a provider is connected. Approval does not send money.
7. **Date change (D-42):** each buyer chooses keep or refund (ticket price) within **14 days** of notice; default **keep**.
8. An event whose **QR check-ins are under 30% of tickets sold** (only QR scans count, not manual or backup-code entries) is **held for owner review** before any payout (D-158).
9. Admin can freeze an organizer or event and every payout stops. A sales hold (D-195) is separate: it blocks new checkouts and limit raises and does not stop payouts.
10. Every payout, refund and admin action appears in the audit log.
11. **Hold-mode tests (S12), run in hold mode and, where they apply, in the dormant split mode (D-149):**
    - an event's money is released 72 hours after it ends only when D-145 and D-158 pass; any open item keeps it held;
    - two releases started at once (the job and ad6 "Release hold") send **exactly one** Transfer;
    - a Transfer timeout or `pending` is **never retried**; a retry happens only after verify shows `failed` or `reversed` (D-146);
    - the approval URL **rejects a forged transfer** (unknown reference, wrong amount, recipient or organiser) and, when our endpoint is down, the transfer is blocked, not paid (D-157);
    - a refund after release opens a debt; the debt is netted only from later **released** money, never from another event's held money (D-159); sales pause while it's open (db2);
    - a failed Transfer returns the money to held and shows po3;
    - `payout_mode = split_next_day` is **refused while `SPLIT_ENABLED` is off**;
    - the daily balance check alerts when the Paystack balance is below money held for organisers plus pending refunds (S5).

### 4.5 After the slices (Later, only after one real event succeeds)

Other squad bundles (Crew of 4 ships, D-152); face-value resale ("Return to pool"); USSD; host pages and follow; promo codes and ambassador links; message blasts; native scanner; native buyer app. **Hidden at launch (D-48, no entry points):** interests onboarding (o2), registration questions (m6/m7), message all guests (m12), drag to reorder (m1/m10), message the host (b4), host Follow and follower counts, per-gate scanner options and wrong-zone verdict (m17/s13d). **Featured (p1) is in for launch (D-64).** See section 15.

### 4.6 Gate before real money

No public ticket sale with real money until all of these are true:

1. Business registered and Paystack upgraded to a Registered Business account (section 14).
2. A lawyer has reviewed **Terms, Privacy, refunds, and cookies** (D-50) and the payout/refund approach; approved legal pages are ready.
3. Data Protection Commission registration filed.
4. These tests pass on staging: lost-webhook recovery, forged and replayed webhooks, oversell race, offline scanning drill, cancel-and-refund drill, cross-organizer data access (RLS) suite.
5. An independent security review of payments, webhooks, RLS and login, with no open Critical or High findings.
6. The owner has tested the whole flow on an iPhone.
7. The owner gives explicit written approval to switch production on.
8. **Money drills pass on staging (S12, D-157):** forged transfer request rejected by the approval URL; approval endpoint down → transfer blocked; double release → one Transfer; Transfer timeout → no retry; debt netting order; split switch refused while off.

---

## 5. Data model sketch and ticket lifecycle

This is a sketch to agree on shape. The exact tables are designed in Slice 0.

### 5.1 Rules for every table
- Every table has **RLS on**, and a test proves who can and cannot read it.
- Money is stored as **whole numbers in pesewas** (GH¢ 250 = 25000). Fee rates use **basis points** (6% = 600, 1.95% = 195) and **fixed per-ticket surcharges** in pesewas (GH¢1 = 100). Never decimals on stored amounts.
- Money and ticket status are changed **only** by database functions that lock the rows involved. Website code never edits balances or ticket ownership directly.
- Each money-creating action has a **unique reference** so doing it twice has no effect the second time.

### 5.2 Main tables

| Table | What it holds |
|---|---|
| `profiles` | One row per person who signs in (organizer, admin) |
| `organizers`, `organizer_members` | Organizer accounts and who belongs to them |
| `organizer_verifications` | Ghana Card check status, payout-name match, verified date, reviewer |
| `payout_accounts` | Where the organizer is paid (MoMo or bank recipient), name-match result |
| `events` | Title, slug, venue, start and end time, capacity, status, QR mode: rotating 30-second QR by default, `fixed_qr` (boolean, default false; Fixed QR for small, low-risk events, D-34, D-150; no 15-second mode, D-123), `free_ticket_allowance` (default 100), `whatsapp_delivery_enabled`. `payout_mode` (`hold_transfer` default, `split_next_day` refused unless `SPLIT_ENABLED`, D-149). |
| `organizer_free_ticket_packs` | Prepaid MoMo purchases for free registrations above allowance (tickets bought, tickets used) |
| `ticket_tiers` | Name, price in pesewas, quantity, `admits_count` (1 for normal tickets, **4 for Crew of 4**, S14), sale window, zone. A crew counts as 4 tickets toward the 10-per-order and 10-per-phone limits and creates 4 `tickets` rows (one QR each). |
| `ticket_holds` | A buyer's 10-minute reservation of tickets (expires automatically) |
| `orders`, `order_items` | A purchase: buyer details, fee breakdown, total, status |
| `payments` | The Paystack reference, status, verified amount and currency |
| `tickets` | One row per admission: status, zone, holder name ("Guest of {name}" for tickets 2..n until sent, S16), **per-ticket Ed25519 public key**, revocation counter. The encrypted private key and the backup code are in `ticket_secrets`, not on this table (D-156). |
| `ticket_secrets` | Per ticket: encrypted private key, encrypted backup code, and the wrapping key id. Buyers do not read this table. Whoever holds the unguessable `/c` or `/pass` link receives the decrypted key for that ticket (D-156). |
| `ticket_scans` | Every scan, with device, time, verdict, and whether it was a manual entry |
| `gate_links` | Scanner links per event per person: expiry, revoked flag, one-time-code state and the device the pack is bound to (D-120; no PIN) |
| `ledger_accounts`, `ledger_entries` | Double-entry money records |
| `payout_holds`, `payouts` | Hold reasons (payout_change, freeze, report, flag, over_cap, debt, review); per payout: `release_at`, `release_status` (waiting_event, scheduled, held, sent, failed, reversed, cancelled), `transfer_code`, unique `reference`, `payout_mode`. Organisers keep `paystack_recipient_code`, and `paystack_subaccount_code` (nullable, split mode only) |
| `refunds`, `refund_items` | A refund batch and each buyer's refund |
| `payout_transfers` | **Paystack payout Transfers** (D-146), one row per attempt: payout id, unique `reference` per attempt, amount, recipient code, organiser, status (`scheduled`, `sending`, `sent`, `failed`, `reversed`, `blocked`), Paystack `transfer_code`, verify result. A row lock / state machine on the payout row means the release job and ad6 "Release hold" can never both send (S3). The approval URL (D-157) checks against this table |
| `ticket_transfers` | **Sending a ticket to a friend** (D-43, D-114, t1–t4): ticket, from, to, claim code state, new key pair issued. Named so it never collides with payout Transfers (S11) |
| `organizer_debts` | Debt per organiser (D-147, D-159): amount, cause (refund ids), opened at, freeze-warning date, recovered amounts (from released money or MoMo / payment link), status |
| `coupons`, `promoter_links`, `featured_slots`, `waitlist_entries` | Coupons and their use counts, promoter links, Featured days bought, waitlist |
| `cohost_roles`, `gate_locks`, `date_changes` | Co-host permissions (D-117, D-138), backup-code lockouts per scanner (D-46), date-change count per event (D-85) |
| `passkeys`, `stepup_tokens`, `wa_chat_state`, `free_pack_usage` | Passkeys, short-lived confirm-it's-you tokens, WhatsApp chat state machine (wa1–wa20), free-ticket pack use |
| `organizer_identities` | Unique constraints: one organiser account per **Ghana Card number** and per **payout account** (D-161) |
| `inbox_events` | Incoming webhooks, stored before they are processed (unique by provider event ID) |
| `outbox_messages` | Outgoing WhatsApp and email, with status, tries, next try time |
| `rate_limits` | Counters for per-action limits |
| `audit_log` | Who did what, when, and why |
| `reports` | "Report this event" messages: event, type (scam, pay outside the app, didn't happen), details, optional contact, status open until the owner closes or dismisses it (D-195). Not an organiser-level report |

### 5.3 Money accounts (double-entry sketch)

Each payment creates balanced entries between accounts such as: `buyer_payment_clearing`, `organizer_payable`, **`organizer_held`**, **`organizer_debt_receivable`**, **`refund_reserve`**, `platform_fee_revenue`, `processor_fee_expense`, **`transfer_fee_expense`**, `refunds_payable`, `payouts_paid`. At any moment the sum of debits equals the sum of credits, and a daily check compares our books to Paystack.

**Daily pooled-balance checks (S5):** (1) the Paystack balance is at least everything held for organisers plus pending refunds; (2) the ledger shows a **"My Ticket revenue available"** figure, and the owner withdraws only up to it. *Ask the lawyer* whether a separate settlement or escrow bank account is better than one pooled balance (commingling). **015b (D-192, owner 2026-12-06):** a low or failed daily Paystack balance check warns on /admin/payouts and notifies the owner only. It never holds, pauses, or blocks payouts. It does not compute "My Ticket revenue available". An unknown check is shown as unknown.

### 5.4 Order and payment lifecycle

```mermaid
stateDiagram-v2
    [*] --> Held: buyer picks tickets (10 min hold)
    Held --> PendingPayment: buyer taps Pay
    Held --> Expired: hold runs out
    PendingPayment --> Paid: webhook verified AND verify call confirms
    PendingPayment --> Failed: payment declined or timed out
    PendingPayment --> Expired: hold runs out, no payment found
    Paid --> Refunded: event cancelled or approved refund
    Paid --> PartlyRefunded: pro-rata or partial refund
    Expired --> Paid: late payment found, stock still available
    Expired --> Refunded: late payment found, sold out (auto-refund)
```

### 5.5 Ticket lifecycle

```mermaid
stateDiagram-v2
    [*] --> Issued: order becomes Paid
    Issued --> CheckedIn: scanned at the gate (synced to server)
    Issued --> Voided: event cancelled, refund, or fraud
    CheckedIn --> Issued: admin reversal (mistake), logged
    Issued --> Returned: later, holder returns to pool
    Returned --> Reissued: later, new buyer pays, old ticket revoked
```

Direct edits that skip these steps are not allowed.

### 5.6 Holds
A hold is a row with an expiry time. A database function counts available tickets while locking the tier's row, so two buyers cannot take the last ticket. "Available" always ignores holds past their expiry time, so a stale hold never blocks a sale, and the minute worker cleans up expired holds.

---

## 6. Payments, payouts, refunds and fraud

### 6.1 Prices and fees (exact rules)

Fee names on every screen, receipt, email, legal page and admin view: **Booking fee** (6% + GH¢1.50, includes email and WhatsApp delivery) and **Payment fee** (1.95%) (D-93). All-in prices on every card, with decimals, plus "Prices include all fees"; money never wraps (D-94). Free-event packs GH¢25 / 50 / 75 / 125 become GH¢25.50 / 50.99 / 76.49 / 127.49 after the payment fee (price / 0.9805), shown as price + payment fee + total, as on Featured (D-95). Featured slot prices are GH¢100 / 40 / 250 per day plus the payment fee (D-81). Free WhatsApp claiming is free (D-71). There is no GH¢0.50 WhatsApp add-on on that claim. WhatsApp prices are shown all-in (D-72). **"Free tickets running out · Add a pack"** shows once 90 of the free 100 are used (D-142). GH¢ 0 tickets (guest list, 100%-off coupons) are free tickets and use the free 100 (D-115); a discount never exceeds the price. **Caps (D-121):** paid ticket prices plus live holds across all events are checked in the hold transaction; orders that would cross the cap are refused; all events pause at the cap; only late payments may exceed it, and that money is held.

#### Paid tickets (locked, D-38, D-39)

| | Rule |
|---|---|
| Platform fee | **6% of ticket price + GH¢1.50 per ticket** (My Ticket); **email and WhatsApp included** |
| Payment processing | **Paystack 1.95%** paid by the buyer, applied inside the **all-in** price |
| Buyer sees | **One all-in price** on tier, checkout, WhatsApp review, and receipt |
| Organizer receives | **Exactly the listed ticket price** (in pesewas) |

**Worked examples (round to pesewas in code):**

| Ticket price | Platform (6% + GH¢1.50) | Subtotal | Payment fee (Paystack 1.95%) | Buyer pays |
|---|---|---|---|---|
| GH¢ 100 | GH¢ 6 + GH¢ 1.50 = **7.50** | GH¢ 107.50 | GH¢ 2.14 | **GH¢ 109.64** |
| GH¢ 250 | GH¢ 15 + GH¢ 1.50 = **16.50** | GH¢ 266.50 | GH¢ 5.30 | **GH¢ 271.80** |

Formula (in pesewas): `platform = round(0.06 × ticket) + 150` per ticket; `subtotal = ticket + platform`; `buyer = round(subtotal / 0.9805)` (that is, subtotal ÷ (1 − 0.0195)); `payment_fee = buyer − subtotal` (shown as **one number**). Paystack takes 1.95% of the **whole amount charged**, so the subtotal is grossed up: after Paystack's fee, the ticket price and booking fee arrive in full. The same gross-up is used for Featured (D-81) and free-event packs (D-95). On the tier row the all-in price is per ticket; for an order the payment fee is worked out once on the order's subtotal (2 × GH¢ 250 = GH¢ 543.60; Crew of 4 at GH¢ 900 = GH¢ 979.09, D-72), so a multi-ticket total can differ from tickets × tier price by 1 pesewa.

**Coupons (S15):** the 6% is worked out on the **discounted** ticket price; the GH¢1.50 per person and the gross-up are unchanged (GH¢ 250 with 20% off → ticket 200 → GH¢ 217.75, as on m4 and s04c).

Rules:
- **One price everywhere.** The tier row, checkout and receipt show the same number.
- **Group tickets (Crew of 4, D-152):** four tickets, so the booking fee is `round(6% × price) + GH¢1.50 × admits_count` (GH¢900 → 54.00 + 6.00 = 60.00 → GH¢979.09 all-in, D-72). If a crew price doesn't divide by 4, each ticket's share is rounded to the pesewa and the last ticket takes the remainder (S14).
- **The fee is calculated** per line item as `round(6% × price) + 150 × admits_count` in a database function, rounded to whole pesewas, with **golden tests** (S15): 100 → 109.64; 250 → 271.80; 225 → 244.77; 2 × 250 → 543.60; 2 × 250 with FRIENDS10 (10% off) → 489.55; Crew of 4 at 900 → 979.09; 200 (250 with 20% off) → 217.75.
- **Buyer pays all fees by default** unless a later host-absorption toggle is added.
- Everything is in **Ghana cedis only** at first (section 15 for foreign cards).

#### Free events and free tiers (locked, D-40)

| | Rule |
|---|---|
| Guest checkout | **GH¢0** — no Paystack charge for a free claim |
| Default delivery | **Resend email** + in-app QR (same ticket mechanics as paid) |
| Organizer allowance | First **100** free tickets per event cost **nothing** for the host |
| Above allowance | **GH¢0.50 per ticket**, bought in packs **50 / 100 / 150 / 250** = **GH¢25 / 50 / 75 / 125** before registration reopens |
| WhatsApp claim | **Free.** D-71 wins. A ticket claimed in the chat is not a GH¢0.50 add-on |

### 6.2 Payout timing — hold, then Transfer (locked, D-144; split dormant, D-149)

**My Ticket controls payout timing (D-109, method per D-144):** every paid order is charged to My Ticket's own Paystack main account (Registered Business, manual payout, D-148). The ledger keeps each organiser's held balance per event. The backend pays organisers by **Paystack Transfer** when their money is due (D-145, D-146); holds (D-88 24 hours, freeze, flags and reports, over-cap money, refund recovery) simply mean no Transfer is sent yet. Refunds use held money first, then become organiser debt (D-147). A payout-account change still has a **24-hour hold** plus a WhatsApp alert to the old number (D-88). **Paystack confirmed (D-168):** collecting for organisers and paying by Transfer is OK; MoMo refunds return to the same wallet. **Open:** lawyer review of holding organisers' money (BoG Notice No. 43; Act 987); written sign-off on the **72-hour hold** after the event.

**Paystack facts (Ghana, checked 1 Dec 2026; amended 1 Dec 2026 per Paystack Support email, D-168):**
- A Paystack **subaccount cannot hold funds** for a delayed release (Paystack support, **10 Nov 2026**), so holding uses the main account and Transfers.
- **Transfers, Paystack Balance and manual payout are for Registered Businesses only** (Starter accounts have none of them and a GH¢30,000 lifetime limit). We plan as Registered (D-148).
- **Collect-and-Transfer model confirmed** (D-168). Paystack asked how long we hold funds; our plan is **72 hours after the event ends** with no open disputes or refunds.
- **No Paystack reserve or rolling hold** on the account (D-168). This is separate from My Ticket's internal **`refund_reserve` ledger** (D-160).
- **API Transfers** with **transfer confirmation off** need no per-transfer OTP when the **transfer approval URL** is on (D-157, D-168).
- **Transfers work in test mode in cedis** (sandbox simulation, D-168).
- Transfers cost **GH¢1** (MoMo) or **GH¢8** (bank), paid by My Ticket (D-146). Minimum **GH¢10**. Default batching limits: **GH¢50,000** per transfer, **GH¢250,000** per hour, **GH¢500,000** per day — **unverified, pending Paystack (D-168)**; loaded from env (`MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS`, `MYTICKET_PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS`, `MYTICKET_PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS`), not hardcoded in application logic.
- Paystack does **not** refund its **1.95%** processing fee.

| Topic | Rule |
|---|---|
| Money flow | Every paid order is charged to **My Ticket's main account**; the ledger holds it per organiser and event (D-144) |
| Organizer timing | **72 hours after the event ends** (after the last day for multi-day passes), when nothing is open (D-145); one Transfer per organiser per event, split above per-transfer max (default GH¢50,000, unverified — D-168) |
| New organizer cap | **GH¢3,000** ticket **face-value** sales **in total across all events** (D-151) until **one clean event**: ended, not cancelled, no open refund or dispute **72 hours** after end, **and at least GH¢500 of paid sales and 20 QR check-ins**; free events never count (D-161) |
| Standard per-event cap | **GH¢10,000** ticket face-value sales **per event** after a clean event (and default for organisers past the new-organiser gate) |
| Limit requests | Organiser requests a higher limit (**lm1 → lr1 → lr2**); a platform admin answers by hand in **ad8** within **1 working day** (D-194: automatic up to GH¢10,000 when every check passes and the owner has switched the rule on; otherwise ad8; above GH¢10,000 still the owner). An open report on any of that organiser's events, or a sales hold on the organiser or the event in the request, leaves the request pending (D-195). The switch stays off by default. An ask that is not above the cap already in force is refused (D-178); raises above **GH¢10,000** need the **owner** (D-47) |
| Refund reserve | **1% of ticket value** to start (D-160), set aside from the booking fee in `refund_reserve`, mainly for chargebacks after release |
| Card hold for new organisers | Organisers without **3 clean paid events** have the **card** part of their sales held **14 days** after the event (MoMo follows the 72-hour rule); events where most sales come from a few cards or devices are flagged for the owner (D-160, S7) |
| Refund liability | **Organizer is contractually liable**; before release refunds come from held money; after release they become debt, recovered only from money **released** after another event ends cleanly, never from money held for an upcoming event, or by MoMo / payment link (D-147, D-159) |
| Dormant split mode | Next-day Paystack split to organiser subaccounts with `transaction_charge` fees, behind `SPLIT_ENABLED=false` and `payout_mode`; hidden "split mode" screen states; tests run in both modes (D-149) |

**Automatic safety checks on every payout:**
- The event is not cancelled and has no open report, refund request or dispute, and **no refund or date-change window is still open** (D-42, D-158). Slice 017 stores reports and does not change the release check, so this "no open report" line is not what release does today (D-145, D-195).
- **QR check-ins are at least 30% of tickets sold**; otherwise the payout waits for owner review. Only QR scans count, not manual name lookups or backup-code entries (D-158).
- The payout account name matches the Ghana Card name, and **no payout-account change was made from 72 hours before the event until release** without the owner's OK (D-132, S6).
- The payout amount equals the ledger's figure (a mismatch freezes it).
- The global **"Pause all payouts"** switch (ad14, passkey) is off (S9).

**No double payouts (S3):** a payout row moves `scheduled → sending → sent` under a row lock, so the release job and ad6 "Release hold" can't both send. Each attempt has its own reference in `payout_transfers`. A retry happens only after Paystack's verify call shows `failed` or `reversed`; a timeout or `pending` is never retried, it is re-checked.

**Transfer safety (D-157, B2):** with OTP off for automated Transfers, anyone holding the live secret key could send money, so:
1. The Paystack **transfer approval URL** is on. Paystack asks our endpoint about each Transfer, and we must answer within a few seconds: **200** only when the reference exists in `payout_transfers` with status `scheduled` and the amount, recipient code and organiser match the ledger exactly; **400** for anything else, plus an owner alert. If our endpoint is down the transfer is blocked, not paid.
2. A **per-transfer cap and a daily total cap** in our code, below Paystack's tier limits.
3. Transfers go only to the organiser's **verified recipient**; no admin screen can type a new recipient.
4. A **daily email to the owner listing every Transfer** (out-of-band, from the ledger, not from Paystack).
5. The live secret key is never in staging or in reach of build agents; rotate it on any leak.
6. **IP whitelisting: not for now.** Paystack's whitelist needs fixed public IPv4 addresses; Cloudflare Workers don't have them on normal plans (dedicated egress needs Enterprise or a paid static-IP proxy). Decide later. *(Uncertain: Supabase pg_net egress IPs not checked.)*
7. Drills before real money: forged transfer → rejected; approval endpoint down → blocked (section 4.6 #8).

**Tiny payouts (N5):** amounts under GH¢10 carry over (D-146). A bank Transfer costs GH¢8, more than the booking fee on 1–2 cheap tickets. *Open question for the owner:* a minimum for **bank** payouts (MoMo Transfers cost GH¢1).

### 6.3 Payment flow (step by step)

1. The buyer taps Pay. The server creates one payment attempt with a **unique reference** and an **idempotency key** from the page, so a double tap returns the same attempt.
2. Paystack starts the MoMo prompt (or card form). The buyer waits on our calm waiting panel.
3. Paystack sends a **webhook**. We first check its signature (HMAC-SHA512 of the raw body, compared in constant time). A bad signature gets 401 and is logged.
4. The webhook is **stored in `inbox_events` first** (unique by Paystack event ID, so repeats are ignored).
5. The worker calls Paystack's **verify** endpoint and checks amount, currency, reference and organizer. Only then does a database function mark the order **Paid**, issue the tickets, and write the ledger entries, all in one step.
6. The same step writes the confirmation messages to the **outbox**.
7. **We never trust the browser redirect, an SMS alert, or a screenshot** as proof of payment.
8. **If no webhook arrives:** the success page asks our server for the status every few seconds, and the minute worker re-checks every pending payment with Paystack's verify call for the first minutes, then hourly for a day. A payment in an unknown state is never dropped.
9. **Timeouts and retries:** every outside call has a timeout; retries only happen where repeating is safe; anything that fails repeatedly goes to a "dead" list and alerts the owner.

**WhatsApp checkout (D-57, D-58):** same hold and verify path. Buyer confirms MoMo number (default the WhatsApp number) and network (**MTN / Telecel / AT Money**, D-143), then **Paystack MoMo Charge** with **180 seconds** to approve. Timeout, decline, insufficient funds, or hold expiry take **no money** and offer retry. **Pay-link fallback** opens web checkout on myticket.gh. Tickets and the WhatsApp ticket message (event **poster thumbnail** plus the link to the live ticket; never a QR picture, and the pass link is never put inside a QR, S20) send **only after** webhook signature check **and** verify call succeed.

### 6.4 Cancellations, postponements and refunds (policy in plain English)

**Refunds never include fees (D-122).** That applies to organiser cancels, date-change refunds, late payments, Featured slot refunds, and every other refund, except duplicate charges (D-162) and a coupon that is already used up when the payment is marked (D-171). When the refund safety stop (D-130) holds part of a cancellation refund, organiser and admin, and the buyer on their ticket (tk7), see **"Refund in progress"**: the ticket price only, "Fees are non-refundable", and **within 14 working days after your refund is approved** (D-169); it becomes "Refunded" once sent (D-135, D-141). **Exceptions:** a duplicate charge (D-162) and coupon exhausted at payment (D-171) are refunded in full, fees included.

**MoMo refund timing (D-168, D-169; Paystack Support 2026-12-01):** Mobile Money refunds always go back to the **same wallet** that paid. **Customer promise:** **up to 14 working days** (owner 2026-12-01), covering My Ticket processing before Paystack sends the refund. When a refund is **approved**, buyer-facing copy uses: *"We've approved your refund. It will go back to the Mobile Money wallet you paid with, within 14 working days."* (Shorter "within 14 working days" variants are fine where space is tight; not "instant", "immediate" or "within minutes".) **Paystack network leg:** once My Ticket sends the refund via Paystack, MoMo typically credits the wallet in **3–5 working days** (D-168) — use for internal ops and support, not as the buyer headline. **Internal SLA:** start Paystack's refund API promptly once a refund is due or approved; aim to complete My Ticket's side well inside 14 working days; alert on refunds stuck before Paystack send. **Card refund timing:** no source in the Paystack email — do not promise a card timeline in copy until confirmed.

**What the buyer sees on every event page:** "If this event is cancelled you get the **ticket price** back. **Fees are not refunded.**" One rule for every event (D-153): refunds only for a cancellation or a date change the buyer can't attend; ticket price only, fees never (D-122).

**Where refund money comes from (hold from day one, D-144 to D-147):**
- **Before release** (up to 72 hours after the event ends, D-145): the refund is paid from the event's **held money** in My Ticket's main Paystack account and taken off the organiser's held balance. The organiser owes nothing. Almost every refund (cancellation, date change, sold-out late payment, shut-down) happens here, because an open cancellation, refund request, report or dispute stops the release.
- **After release** (late chargebacks, "didn't happen" reports): My Ticket refunds the buyer from its own balance and the amount becomes **organiser debt** (D-147, D-159): taken only from money **released** to them after another event ends cleanly, **never from ticket money held for an event that hasn't happened yet**, otherwise paid back by MoMo or a payment link (db1, db3). While the debt is open their sales are paused and new events, payout-account changes and limit raises are blocked; unpaid after 14 days, the account is frozen (the organiser gets a warning 4 days before, oe5; *flag:* D-133 makes freezes person-only, so the owner applies it from ad15).
- **Refund safety stop (D-130):** if **any refund after release** (or a cancellation) needs more than the held money covers (or more than My Ticket's Paystack balance), the covered part is refunded at once and the rest waits for the owner ("Refund in progress").
- Always the **ticket price only** (D-122).

| What happens | What the buyer gets | Who does it |
|---|---|---|
| **Organizer cancels the event** | **Ticket price** back automatically to the same Mobile Money wallet or card (**fees non-refundable**, D-41), paid from the event's held money. We start the refund within 5 minutes. **MoMo:** **up to 14 working days** to the same wallet (D-169); Paystack's MoMo network leg is **3–5 working days once sent** (D-168). **Card:** timing not confirmed — do not promise a timeline. | Organizer or admin presses Cancel; the system does the rest |
| **Event date changes** | Each buyer chooses **keep** (ticket stays valid) or **refund (ticket price)** within **14 days** of notice. **Doing nothing means keep.** Tickets chosen together are one refund for the sum of their shares (D-180). | Organizer sets the new date |
| **Event shut down at the gate or washed out** | Unscanned tickets get the **ticket price back**; scanned tickets on multi-day events get a fair share of the ticket price back (decided from scan logs). Fees are never refunded (D-122). Admin reviews in the first version. | Admin |
| **Buyer changes their mind** | **No refund (D-153).** Refunds happen only when the event is cancelled or its date changes and the buyer can't attend (within 14 days, D-42). There is no organiser refund-rule choice and no "refund until 48 hours before" option. The ticket can be transferred to a friend until 1 hour before (D-43). (Face-value return-to-pool resale comes later.) | — |
| **Ticket will not scan** | **Never** the buyer's fault. Use the backup code or look the person up at the gate. No repurchase, no penalty. | Gate staff |
| **Paid but no ticket** | The ticket is issued once payment is verified. If the event sold out in the meantime, the buyer is refunded the **ticket price** automatically (fees non-refundable, D-110, D-122). | System |

**Fees on cancel:** platform and Paystack fees are **not refunded** to the buyer (D-41, D-122). Paystack keeps its 1.95% on a refunded payment; the buyer already paid it as the Payment fee, so it costs neither My Ticket nor the organiser. The refund reserve (a slice of the booking fee) covers chargebacks after release that can't be recovered.

**How refunds are carried out:**
- One refund batch per cancelled event, with a **unique key per payment**, so pressing Cancel twice does nothing extra.
- Refunds go through **Paystack's refund API** on the original payment, from My Ticket's main balance (the held money), back to the same MoMo wallet or card (D-168). Where Paystack cannot refund (for example an old card or closed wallet), the buyer gets a **single-use myticket.gh link**, sent to the original email or WhatsApp number on the order, to enter new MoMo or bank details. The MoMo name must match the order's name where name lookup exists, and the network must be a Ghana network; the amount is capped at the ticket price; **the owner approves each one** and it is logged (S4, D-61). Details are never taken in a chat. **Open:** card refund timing; MoMo network coverage for **Resolve Account Number** (D-168).
- Each refund is booked against the organiser's held balance for that event; after release it opens an organiser debt (D-147).
- If a refund fails ("needs attention"), it stays open and is retried. The single-use link for new refund details was deferred after slice 011 (D-179). 015b builds that link for a Paystack-refused refund only, under locked D-192. 016a adds a dedicated sender for the link notice, off until a provider is connected. Approval records the new details and does not send money. Details are never taken in a chat.
- Every buyer gets a refund reference to show their network or bank.
- **Slice 011 (D-179):** only the event owner can cancel, after an email code that lasts 10 minutes. The refund is the ticket price from held money. A `failed` refund stays open (D-176). The details link is not built yet. On the Cloudflare free plan a large event cannot start every Paystack refund within 5 minutes; the buyer promise stays 14 working days (D-169).
- **Slice 012 (D-180):** only the owner can move the date, after the same kind of email code. At most two changes, each new start within 90 days. The server refuses a third change or a later date and does not cancel the event. Sales continue. Paid buyers have 14 days to keep or take the ticket price back (fees never). Doing nothing means keep. A second change restarts those 14 days; tickets already refunded stay refunded. Tickets chosen together are one refund for the sum of their shares, and the order total cannot exceed the ticket price. Open holds are released. An open window blocks a clean event. Buyer copy uses D-169. The details link was still unbuilt after slice 012. 015b builds it under locked D-192, and 016a adds a dedicated sender that stays off until a provider is connected.
- The ledger books the reversal in balanced entries.

**Dormant split mode (D-149, off at launch):** if next-day split is ever switched on, the organiser's share settles to their subaccount the next working day, so a refund after settlement comes from My Ticket's balance and becomes organiser debt, recovered through `transaction_charge` on their later sales (rules in `reviews/no-holds-impact-t161.md`). These states stay hidden until the switch is on.

**Not offered in version 1:** 105% platform credit instead of a refund. It would make My Ticket a store of value (money kept on behalf of buyers), which our own legal notes say to avoid. Cash refund only.

### 6.5 Scams and fraud: what we do about each

| Threat | What the scammer does | What stops it |
|---|---|---|
| **Fake promoter ("ghost event")** | Copies a real artist's poster, sells 200 tickets, disappears | Ghana Card name matched to payout account; **sales limits** and limit requests (D-144, D-151); manual review for large or celebrity events; "Verified" badge only when checks pass; "Report this event" button; evidence packet for Ghana Police CID and the Cyber Security Authority |
| **Resold screenshots** | Sells one QR screenshot to 10 people over WhatsApp or Instagram | Default: QR changes every 30 seconds so screenshots go stale; first scan wins. **Fixed QR** (organizer opt-in, off by default): static QR is **single-use**—only the first scan is valid; later copies get amber/red with original scan time. Warnings and verified official links; face-value resale inside the app later |
| **Whole-pass sharing** | Sends the pass **link**, not a screenshot | First scan wins and the duplicate is flagged; resending a ticket makes a fresh link and revokes the old one; later, binding a pass to the first device that opens it |
| **Fake payment proof** | Shows a forged MoMo alert, fake pay links, or forges a webhook | Tickets only come from a signed webhook **plus** a verify call; **pay only in the official My Ticket WhatsApp chat** or on **myticket.gh**; never ask for screenshots, PINs, or payment outside MoMo prompts (D-61) |
| **Bots buying all tickets** | Scripts the checkout or WhatsApp | Turnstile, per-IP and **per-phone rate limits**, max **10 tickets per order and per phone per event**, counting a pending paid order and a free claim together (D-61, D-174) |
| **Gate collusion** | Staff wave people in or sell ghost entries | Gate staff see no money; every scan is logged with time and device; the organizer can compare a hand-clicker headcount with scan totals; unusually many manual entries are flagged |
| **Card chargebacks** (Ghanaian and foreign cards) | Attends, then disputes the charge | Gate scan times are kept as evidence; an evidence packet is assembled when a dispute webhook arrives; a chargeback after release becomes organiser debt (D-147) |
| **Card-fraud cash-out** | An organiser buys their own tickets with stolen cards, the event "happens", the money is paid out, and the disputes arrive weeks later | Card part of sales held 14 days for organisers without 3 clean paid events; events where most sales come from a few cards or devices are flagged; QR check-ins must be at least 30% of sales; refund reserve 1% (D-158, D-160, S7) |
| **Leaked Paystack key or insider** | Uses the secret key, or an admin login, to send Transfers to their own account | Transfer approval URL checks every Transfer against the ledger, per-transfer and daily caps, verified recipients only, daily Transfer email to the owner, key kept out of staging and agents (D-157) |
| **Account takeover** | Steals an organizer login to redirect payouts | Changing the payout account triggers a hold and re-check; from 72 hours before an event until its money is released any change waits for the owner (D-132); admin actions need a passkey |
| **Blocked organiser** | A blocked organiser tries again | Blocking is person-only (owner) and logged; the Ghana Card number and payout account are unique, so a blocked organiser can't open a second account with them (D-161, N7) |

---

## 7. QR codes and the scanner

### 7.1 What a ticket contains

**Wallet button (D-96):** iPhone shows "Add to Apple Wallet", Android shows "Add to Google Wallet", desktop shows "Send the Wallet pass to my phone". An Android install tip sits next to the iPhone tip. Wallet passes carry the fixed, single-use backup QR (D-44). **Multi-day passes (D-113, amends D-102):** no Wallet backup QR on multi-day passes; a day is the session window; a pass is sold out when any covered day is full. Transfer cut-off before the first covered session, and per-day refund share, are still to confirm (section 16).
- **Fixed, signed part:** ticket ID, event ID, zone, valid-from and valid-until, a revocation counter, the **ticket's public key**, and an **Ed25519 digital signature** over all of it made with the event's private key. The event's private key never leaves the server; the event's public key goes in the gate pack. Editing any field makes the signature fail.
- **Rotating part (default mode, D-156):** each ticket has **its own Ed25519 key pair**. The server makes it when the ticket is issued and keeps the private key encrypted. The buyer's device receives the ticket's private key on the **first online open of the unguessable link** (`/c/{reference}` or `/pass/{token}`; no sign-in, D-156), and from then on signs the current 30-second time slot on the device with no internet. Whoever has the link holds the ticket until the gate marks it used on the first scan, so forwarding the link forwards the ticket. The gate pack holds only **public keys** (event and tickets) plus status, so a gate phone or a copy of its storage **cannot make live codes**. Resending or transferring a ticket makes a new key pair and bumps the revocation counter. There is no separate 6-digit number on the pass (N8). *(Uncertain: Ed25519 support in WebCrypto on older iPhone Safari; if missing, use a small audited library. The architect and security agents confirm the details in spec 001.)*
- **Fixed QR mode** (organizer setting, **off by default**): the QR payload is **static** (still signed). Intended for small, low-risk events. A screenshot can get someone in **once** only.
- **Backup code:** 8 characters, no look-alike letters or digits, on the pass and in the confirmation email.
- **Wallet backup QR (D-44):** Apple/Google Wallet passes include a **fixed, single-use backup QR**; event setting **on by default**; passes already in a wallet keep working if the setting is turned off. Passes set `sharingProhibited` (D-164); the Apple Developer and Google Wallet issuer accounts are opened before Slice 2.
- **Gate fallback:** staff can **search by name + phone** when QR and backup code fail.

The QR is kept small and sparse so budget phone cameras read it quickly at about 20 cm, even in dim light.

### 7.2 Rotation and offline pass (locked)
- **Default rotation: every 30 seconds**, computed on the buyer's phone after one online load.
- **Offline rule:** the buyer must **open the ticket once while online** (at home or on Wi‑Fi) before heading out. Confirmation **email and WhatsApp do not embed the rotating QR**; they link to the live pass and say to open it once before leaving home. A **day-of reminder** (email + WhatsApp) repeats that nudge.
- **PWA cache:** one online open saves the pass assets and the ticket's private key (stored non-extractable where the browser allows) for offline rotation. The ticket keeps working in airplane mode at the gate.
- **Scanner target:** signature verification **offline in under 1 second** on a mid-range phone (section 4.3).
- The scanner accepts the current time slice plus **one slice either side** (about 30 seconds of clock difference tolerated; **30-second rotation only**, D-123).
- **Clock offset:** when the pass is opened online, the page stores `server time minus phone time`. On-device rotation uses the corrected time.
- **Early caching:** the pass and its key can be stored from the moment the ticket is issued (first open of the unguessable link, no sign-in; D-156). There is **no "hide the QR until 4 hours before doors" option at launch** (S32); it may come later.
- **On the iPhone:** Safari cannot raise screen brightness for a web page. The pass shows a bright white card with "Turn your brightness up and show this live screen" (drawn on s07), and keeps the screen awake. The backup code is hidden behind **"Show backup code"** (S19). Screen readers hear the QR countdown and hold timers only at thresholds (for example 10 seconds left), never every second (N3). Encourage **Add to Home Screen** so cache is not cleared casually.

### 7.2.1 Fixed QR (organizer setting, off by default)
- **Purpose:** deliberately **defeats rotating-QR screenshot resale** on most events (section 6.5), while letting trusted hosts of **small, low-risk gatherings** use a simpler static code.
- **Behavior:** static signed QR. **First scan at the gate marks the ticket used.** Any later scan—including from a forwarded screenshot—shows **amber or red ALREADY SCANNED** with the **original scan time** (and gate if known).
- **Not for large or high-risk shows:** default remains rotating QR; the owner can turn Fixed QR off on a flagged event (from the admin event review; logged).
- **Switching (S18):** the QR mode **locks once tickets go on sale**; m18 says so, and says "a screenshot gets in once: the first scan wins". Fixed QR still has the two-phones-offline limit (7.6).
- **Accessibility:** the m18 mode choice is a radio group in a `fieldset` with a `legend` ("QR mode").

### 7.3 Gate packs
Before doors open, gate staff tap **Download gate pack** on the scanner page. The pack holds, in encrypted browser storage: the event's public key, **each ticket's public key** (never a private key or secret, D-156), zone and status, and the list of voided tickets. It is bound to that one staff link and device and stops syncing when the link is revoked. **Gate packs wipe themselves 24 hours after the event ends** (data minimisation under Act 843, N11). It is refreshed whenever the phone has signal (sales continue until the doors close).

### 7.4 What the scanner checks (offline, in this order)
1. The signature is valid for this event's public key (**under 1 second** on device).
2. The ticket has not been voided, and its revocation counter matches.
3. Zone and time window are right for this gate.
4. **Rotating mode:** the time-slot signature verifies with the ticket's public key within the allowed slices. **Fixed QR mode:** skip rotation; enforce **single-use** (if already scanned, amber/red with first scan time).
5. The ticket has not already been scanned on **this** phone (or on any phone that has synced).
6. **Backup code path:** after **5 wrong codes**, **lock code entry for 5 minutes** on this scanner (offline); **QR scanning never locks**. Organiser alert and **unlock** resets tries (D-46).
7. Record the scan locally, show the verdict, and sync when possible.

### 7.5 Verdict screens
Full-screen **green VALID**, **red INVALID** (with a plain reason such as "Wrong event" or "Code too old"), **amber ALREADY SCANNED** (first scan time and gate). No wrong-zone verdict at launch (zones deferred, D-48, s13d). Large text, pure black background, no decoration.

### 7.6 Known limit in version 1: two phones, no signal
With only a web page, two phones that are both offline **cannot tell each other** about scans. If one ticket is shown at two gates at the same moment with no signal at either, both may accept it. We catch this when they sync, flag the second scan, and record it. To keep risk low we recommend one lane per gate pack at no-signal venues, or checking that the phone has signal at the start. A **local pocket-router sync between gate phones** (our Drive docs describe it, with sync in under 1.5 seconds) comes with the native scanner app.

### 7.7 Technical notes for the builders
- Safari has no built-in QR detection, so the scanner page uses a small QR-decoding library that runs in the browser.
- Camera permission and screen wake lock must be tested on iPhone Safari and as a home-screen app.
- Store gate packs in IndexedDB, encrypted with a **non-extractable key generated on the gate device** (WebCrypto), never a key derived from the staff link (D-156).

---

## 8. Email, WhatsApp and notifications

**Paid events:** email and WhatsApp delivery are **included in the buyer fee** (D-38). **Free events:** a claim started in WhatsApp is free (D-71). **No SMS** at launch (D-53). **Organiser daily sales email on by default**, only on days with sales (D-51). **Find my tickets** one-time code by **WhatsApp or email**, buyer's choice (D-52). **Scanner lock** alerts the organiser (D-46).

### 8.1 Ticket email (Resend, locked)
- On **payment confirmation**, send a transactional email through **Resend** (free tier at launch). **Cloudflare Email Sending** is a possible later switch if volume or deliverability needs it.
- **Email content:** event title, date, venue, tier, order reference; a **secure magic link** to the live ticket page; the **8-character backup code**; an **Add to Wallet** button (where the platform supports it).
- **What email must not do:** it does **not** include the **rotating QR** (which would be stale and would train screenshot sharing). Plain copy: **"Open your ticket once while you have internet, before you leave home, so it works offline at the gate."**
- The success page shows the ticket immediately; email is the durable receipt and re-entry path.
- **Refund-details link (016a, D-193):** a dedicated sender, not the generic mailer, sends the single-use link. It stays off until Resend is connected and `REFUND_DETAILS_SEND_ENABLED` is on.

### 8.2 WhatsApp (Meta Cloud API) — buying, delivery, platform (D-56–D-62)

The third mobile-money network is named **AT Money** everywhere buyers and organisers pick a network or see it named (D-143). Never "AirtelTigo". Footer payment-logo badges may still show the brand mark "AT", like "VISA".

**My Ticket's own Meta app and WhatsApp Business Account** (test number now; production number, display name, and business verification later). **Never shared with SokoChat.** The Meta app id is `2324112311765572` (D-197). Secret names only: `MYTICKET_WHATSAPP_ACCESS_TOKEN`, `MYTICKET_WHATSAPP_APP_SECRET`, `MYTICKET_WHATSAPP_PHONE_NUMBER_ID`, `MYTICKET_WHATSAPP_VERIFY_TOKEN`, `MYTICKET_WHATSAPP_TEST_ALLOWLIST`. Outside local, a money or messaging route answers `config_missing` when its required `MYTICKET_*` secret is missing. There is no fallback to `PAYSTACK_*`, `WHATSAPP_*`, or `META_*`.

| Message | When | Notes |
|---|---|---|
| **Ticket buying chat** | Buyer messages official number or taps **Get tickets on WhatsApp** | State machine wa1–wa20; same holds, prices, coupons, waitlist as web (D-56, D-60) |
| Ticket link / image | After verified payment (web or WhatsApp) | Event **poster thumbnail** + link to the live ticket (never a QR picture, S20); email too if collected (D-58) |
| Reminder | 24 hours and 2 hours before doors | **STOP/START** for reminders (D-59) |
| **Day-of nudge** | Morning of event (or fixed hours before doors) | Email + WhatsApp to **every buyer**: open the ticket once online (S27) |
| Organizer alerts | Sales, milestones, refunds, payout sent (oe4), payout failed (po3), money owed and freeze warning (oe5), **scanner lock** | Includes daily sales email (D-51) |
| Refund and change notices | Cancel, date change, refund sent, refund needs details | Also by email (Resend) |
| **HELP** | Buyer types HELP in chat | Routes to a **separate human support number** (D-59) |

**How it works:** inbound messages hit webhook **GET verify-token** handshake; **POST** uses **X-Hub-Signature-256 HMAC**, **fail closed** (D-62). Messages stored in **inbox/outbox** tables; **pg_cron worker** sends and processes. **Free-form replies** inside the **24-hour customer window**; **Utility templates** outside it, submitted after the production domain exists. The refund-details link notice (016a) uses that free-form text path from a dedicated sender, off until its switch and WhatsApp credentials are set. No utility template is submitted for it until the production domain exists (D-62).

**Rules**
- **Meta categories:** tickets and receipts as **utility** templates, not marketing.
- **Cost:** utility messages charged by Meta since 1 October 2026; budget from Meta rate card.
- **Opt-out:** **STOP/START** honored (D-59).
- **Find my tickets** codes via **WhatsApp or email**, buyer's choice (D-52); rate limits per phone. The answer is always "If we have tickets, we've sent a code", whether or not tickets exist (S31).
- **No SMS** at launch (D-53). USSD is later.
- **Support WhatsApp number and help emails** are placeholders until the owner provides them (D-55).

---

## 9. Stack and architecture

### 9.1 Diagram

```mermaid
flowchart LR
    B["Buyer phone (Safari PWA)"] --> W["Cloudflare Workers (Next.js, static assets)"]
    O["Organizer (phone or laptop)"] --> W
    G["Gate staff (scanner page, offline)"] --> W
    A["Admin"] --> W
    W --> D[("Supabase Postgres (London): auth, RLS, money functions, cron")]
    W --> P["Paystack (MoMo and cards)"]
    P -- "webhook" --> W
    D -- "pg_cron + pg_net every minute" --> K["Worker endpoint (protected)"]
    K --> D
    K --> P
    K --> M["Meta WhatsApp Cloud API"]
    K --> E["Resend (email)"]
    W --> R["Cloudflare R2 (posters)"]
    W --> T["Cloudflare Turnstile (bot check)"]
    W -.-> X["PostHog EU and Sentry"]
```

### 9.2 Choices, in plain words

| Piece | Choice | Why |
|---|---|---|
| App and hosting | One Next.js App Router app on **Cloudflare Workers** via **OpenNext** (D-63) | One thing to build, host and understand. Cloudflare's free tier **allows commercial use**. Vercel Hobby forbids commercial use, and the Vercel account was paused; hosting moved to Cloudflare (D-63). |
| Database, login, files | **Supabase**, London. Separate **staging** and **prod** projects | Database, login and security rules in one place. Agents only ever touch staging. Supabase Pro (US$25/month) at launch |
| Who can see what | **RLS** on every table, plus a test suite | The database enforces privacy even if code has a bug |
| Stopping double-sales | **Postgres functions with row locks** | The database handles one buyer at a time on scarce stock. No Redis, one less paid service |
| Background work | **Inbox and outbox tables** with a **minute worker** run by Supabase `pg_cron` and `pg_net`. Cloudflare Cron Triggers only for Worker-side jobs (D-63). | Free. No Trigger.dev or Inngest. The worker endpoint is protected by a secret (named `CRON_SECRET`) |
| Payments | **Paystack Ghana** (Registered Business): MoMo (MTN, Telecel, AT Money) and cards, charged to My Ticket's main account; organisers paid by **Transfer** (D-144). Subaccounts only in the dormant split mode. Signature check, then a verify call, always idempotent | One provider that covers MoMo and cards. Details in section 6 |
| Messages | **Resend** for transactional email; **WhatsApp Cloud API** directly from Meta for links and reminders | Email works before WhatsApp Business is approved; Resend free tier at launch |
| Files and bots | **Cloudflare R2** (posters), **Turnstile**, DNS and registrar | Free tier is enough to start |
| Insight and errors | **PostHog EU** (consent first, no personal data, spending limit of US$0) and **Sentry** free tier, both set not to send personal data | Free, privacy-first |
| Slowing abuse | Rate limits kept in the database: per action, per IP, per user, per organizer, per phone. The answer is **429** with a "try again in" time. **Daily caps** on one-time codes and outbound messages | No extra service needed |

### 9.3 Code layout
**One plain repository** at first (not a multi-app monorepo): a `docs/` folder, a `supabase/` folder for database changes (SQL migrations, reviewed and forward-only), and the Next.js app. A multi-app layout is added only when the native scanner is built. The choice of database access library is made in Slice 0.

### 9.4 Environments
- **Local:** each builder's own sandbox with sample data labelled "Example".
- **Staging:** Cloudflare preview/staging Worker plus the Supabase **staging** project, Paystack **test** keys, WhatsApp **test** number. Outgoing messages from staging only go to approved test numbers.
- **Production:** production Worker, Supabase **prod**, Paystack live keys, real number. **Locked until you give written approval.** Each environment has its own keys, database, signing keys and webhook addresses. A preview never touches production. Secrets are **Cloudflare Worker secrets** (names only) and `wrangler.jsonc` vars (D-63).
- **Three things to prepare before the first build** (learned the hard way on SokoChat): Cloudflare preview access for reviewers, a **staging-only** Supabase service key, and the `CRON_SECRET`. They are set in the tools' settings (wrangler or the Cloudflare dashboard), never pasted in chat or committed to the repo.

### 9.5 Targets (carried over from our blueprint, to be measured)
| Target | Value |
|---|---|
| Overselling | 0 |
| Initial checkout JavaScript | under 150 KB |
| Offline scan time | under 1 second on a mid-range phone |
| Refund started after cancel | within 5 minutes |
| Money records disagree with Paystack | 0 pesewas |

---

## 10. Design rules

Lock these in Slice 0 **before** any screen is built.

- **Fonts:** Syne (event titles and headings), Inter (text and buttons), JetBrains Mono (prices, counters, codes). Numbers use fixed-width digits so ticking numbers do not jump.
- **Colors:** Paper #F7F2EA (background), Ink #16120E (text), Ember #D9441E (main button), Gold #F0B323 (highlights), Forest #0E5A3A (success). Also used in Figma: Sand #EDE5D6, Line #DCD2C0, Muted #6E6457.
- **Scanner:** Black #000000, Valid #00C853, Invalid #FF3B30, Warn #FFB300.
- **Banned:** purple or blue gradients, glowing neon cards, 3D blobs, heavy blur or glass effects (they slow cheap phones), multi-column forms on phones, robotic error messages.
- **Prices:** `GH¢ 250` and `GH¢ 12,500`. Phone fields default to +233.
- **Pages:**
  - The event page has a large poster, date badge, venue, host, tiers with all-in prices, a thumb-zone button, and no competitor ads.
  - Checkout is a **panel that slides up over the event page**.
  - The MoMo waiting panel has a countdown and recovery help.
  - Every event page has a 1200 by 630 share card.
- **Voice:** warm, short, plain. Example: "Your MoMo prompt timed out. Tap below to resend it. Your seats are still held for 6 minutes."
- **Placeholder images:** every poster has a clean fallback so a missing image never breaks a page.
- **Accessibility:** readable contrast, 56 px minimum tap targets on the scanner (44 px elsewhere), keyboard and screen-reader basics; status words at 12 px or larger (N1); error cards use `role="alert"`; radio groups sit in a `fieldset` with a `legend`; timers announce at thresholds only (N3); name fields use `autocomplete="name"`, about 60 characters, and long names wrap rather than clip (test on s07, sc4 and m8, N16).
- **Design source (D-166):** the HTML board `designs/v13.1` (502 frames) with FLOW-MAP.md is the source of truth, staged for the repo's `design/` folder. **Figma status:** behind. Phone board 97-2 lacks the t168–t174 frames and desktop board 91-2 lacks the t146u fixes onward; the t146u desktop resend (259eadd6) is unconfirmed. Figma edits wait for the plan limit and the owner's go.
- **Name:** "My Ticket" and `myticket.gh` are placeholders until trademark and domain checks.

---

## 11. Security and privacy

### 11.1 Rules the code must follow
1. RLS on every table; automated tests prove no organizer can read or change another's data.
2. All money and ticket changes go through locked, repeat-safe database functions.
3. Payment webhooks are signature-checked on the raw body before they are read; every payment is re-verified with Paystack before it counts. **WhatsApp webhooks:** HMAC **fail closed**; secret names only (D-62).
4. Rate limits per action, with a 429 answer; daily caps on one-time codes and messages; Turnstile on checkout and free claims.
5. Secrets live only in environment settings (set with wrangler or the Cloudflare dashboard, never in code or logs). WAF and rate limiting via Cloudflare (D-63). If a secret leaks, it is replaced.
6. Staging and production never share keys, databases, or webhook addresses.
7. No personal data (names, phones, emails) goes to analytics or error tracking.
8. Every **admin action**, every **scanner lock/unlock**, and every money event is written to the audit log (D-46, D-47).
9. **Admin at launch:** **owner-only allow-list** and passkey; support role later per D-47.
10. Scanner links, pass links, and gate packs can be revoked. Gate packs hold only public keys (D-156) and wipe themselves 24 hours after the event (N11).
11. Private files (Ghana Card images, if stored) sit in private storage, readable only by named admins, with a short retention period.
12. **Tokens in links (S30):** single-use, at least 128 bits, a "Tap to sign in" page before use, `Referrer-Policy: no-referrer` on every page, and tokens stripped from URLs sent to PostHog and Sentry.
13. **Money movement (D-157):** Transfers pass the approval URL, caps and verified-recipient checks; the live Paystack secret key is never in staging or within reach of build agents.
14. **No ticket enumeration (S31):** Find my tickets gives the same answer ("If we have tickets, we've sent a code") whether or not tickets exist for that email or phone.

### 11.2 Threats we design against
Fake payment success via the redirect page; replayed or forged webhooks; **forged WhatsApp webhooks**; ticket forgery; screenshot sharing; whole-pass sharing; duplicate entry; **backup-code guessing (5 tries → lock, D-46)**; scanner link leaks; one organizer reading another's data (IDOR); bulk-buying bots; fake pay links and fake WhatsApp numbers (D-61); a stolen organizer login redirecting payouts; fake promoters; staff collusion; **a leaked Paystack secret key** (someone sends Transfers to themselves); **an insider moving money** (owner or admin login misused); a gate phone's storage copied (it holds public keys only, D-156); card-fraud cash-out (D-160); refund details taken by an impersonator (single-use link only, S4). Each gets a test in the plan.

### 11.3 Ghana Data Protection Act, 2012 (Act 843)
- **Register with the Data Protection Commission as a data controller before launch.**
- Collect only what is needed: name, phone and email for buyers; verification documents for organizers.
- Show a plain **Privacy Notice** at checkout. Marketing messages need a clear opt-in.
- Keep a **data map**: each kind of personal data, why we keep it, how long, who can see it, and which outside companies handle it (Supabase, Cloudflare, Paystack, Meta, **Resend**, error tracking).
- Offer **delete** and **access** requests, and have a **breach plan**: who decides, who is told (the Commission and affected people, as the lawyer advises), and how quickly.
- **Payment records retained 6 years**, including after account deletion (D-45).
- **Data stored in London** (Supabase; the app runs on Cloudflare Workers): the lawyer and the Commission must confirm this is acceptable for Ghanaian personal data, or the data is moved first. SokoChat treats this as a launch blocker; so do we.
- Be GDPR-friendly where it is cheap (diaspora buyers).

### 11.4 Organizer identity check (KYC) before payouts
- **Before any organizer is paid:** Ghana Card plus a matching MoMo wallet or bank account name. **By hand for the first organizers**; an automated provider (SokoChat looked at Dojah and Smile ID) when volume grows.
- A name mismatch means no payout until resolved.
- Organizers and their directors are responsible for fraudulent listings under the Organizer Terms.
- For organizers who are companies, check the company registration and who is authorized to be paid.
- **Open decision:** whether we keep photos of ID cards at all, or only record "checked by X on date Y".

### 11.5 Other regulatory notes (to confirm with the lawyer)
- **Payments:** work only through licensed rails (Paystack). **Never offer wallets or stored value.** Holding organiser ticket money until after the event (D-144) needs a Ghana lawyer's sign-off first (BoG Notice No. 43; Act 987).
- **Tax:** record platform fee revenue cleanly; organizers are responsible for their own tax (written in the Terms). VAT registration and the Ghana Revenue Authority's e-VAT come as revenue grows (our Drive documents say around GH¢ 750,000 per year).
- **Cyber security:** report incidents to the Cyber Security Authority as the lawyer advises.

---

## 12. How we build (working rules)

These come from the Big Winner playbook and are binding for all agents on this project.

1. **Propose before building.** A short proposal, your yes, then work.
2. **Stacked pull requests.** Small changes, each building on the last, named `cursor/<feature>-<suffix>`.
3. **Builder tests, then reviewer.** The builder checks its own work at phone width. A separate reviewer runs the full checks (320 to 430 px and desktop, iPhone Safari first) and sends fixes back. You only get a link once a screen passes.
4. **Fresh preview links.** Cloudflare preview links are created and checked in a clean browser each time (D-63).
5. **One screen at a time.** You batch your notes. Merge only when you say "merge", after one CI check.
6. **Agents touch Supabase staging only.** Never prod.
7. **Never promote to production** without your explicit approval.
8. **No secrets in chat.** Names of secrets only.
9. **Budget GitHub Actions minutes and Cloudflare preview deploys.** SokoChat hit build-minute limits (and a Vercel pause) in the past. We batch pushes, avoid auto-previews on drafts, and run the full test matrix only at gates.
10. **Lock the design system before screens.**
11. **Label sample data** ("Example") and keep a clean placeholder for missing images.
12. **"Stop" means stop everything.**
13. **Security has a veto** on any payment, login, privacy, secret or webhook change; only you can overrule it, in writing.
14. **Every payment or messaging change** needs tests for repeated, duplicate, out-of-order and failing messages.

---

## 13. Costs

| When | Item | Cost |
|---|---|---|
| **While building** | Cloudflare Workers free (Workers Paid from staging, below), Supabase free (two projects), Cloudflare R2/Turnstile/DNS free, **Resend free tier**, PostHog free, Sentry free, private GitHub repo | about **US$0** (plus your Cursor usage) |
| **From staging** | **Cloudflare Workers Paid** | about **US$5 per month** (D-63, D-163) |
| **Yearly, from Slice 2** | **Apple Developer Program** (organisation account; needs the registered business) for Apple Wallet passes; Google Wallet issuer account | about **US$99 a year** (Apple); Google Wallet issuer account: *cost not checked* (D-164) |
| **From soft launch** | **Supabase Pro** | **US$25 per month** |
| **Per message** | WhatsApp utility messages (ticket delivery, reminders) | Charged by Meta since 1 Oct 2026. Rough budget only: 1,000 tickets with 3 messages each at about US$0.004 is about US$12. **Rate to be confirmed on Meta's rate card** |
| **Per paid ticket** | Paystack 1.95% of the amount charged (ticket + platform fee grossed up: ÷ 0.9805) | **Paid by buyer** inside the all-in price (D-39) |
| **One-off** | Business registration, Data Protection Commission registration, domain name | Official fees; get current figures |
| **One-off** | Lawyer (holding ticket money and Transfers, caps, Terms, Privacy, trademark) | Get two quotes |
| **One-off** | Independent security review before real money | SokoChat estimate US$300 to 800 |
| **Not in version 1** | Hubtel, USSD rental, the US$1,500 gate hardware kit, Redis, Trigger.dev or Inngest | **US$0** (deferred) |

**Rough revenue picture (paid tickets):** On **GH¢ 100** tickets, platform fee is **GH¢ 7.50** (6% + GH¢1.50) before Paystack pass-through. On **GH¢ 100,000** face-value sales (mixed prices), platform fees are roughly **6% × face + GH¢1.50 × ticket count**. **Free events:** revenue from **packs** above 100 free tickets. A WhatsApp claim is free (D-71). Paystack's 1.95% is buyer-paid pass-through; My Ticket nets the **6% + GH¢1.50** component minus reserves and refunds.

---

## 14. Legal and business prerequisites

Nothing on this list is software, and none of it can be done by an agent. Each one blocks something. **Terms, privacy, refunds, and cookies stay drafts until a lawyer reviews them (D-50).** No real money before lawyer sign-off (with the existing no-real-money gate).

| What | Blocks | Who |
|---|---|---|
| **Register a Ghanaian company** (Registrar of Companies), get a TIN | Paystack Registered Business, real WhatsApp number, signing contracts | You |
| **Paystack Registered Business** with **Transfers enabled, manual payout and Transfer limits set** (D-148) | Live paid tickets at launch | You |
| **Lawyer review** of Terms, Privacy, refunds, cookies, holding ticket money (D-144), and data in London | Public launch and real money (D-50) | Lawyer |
| **Terms and Privacy Notice** (Organizer Terms: caps, refund liability, fraud) | Public launch after lawyer approval | Lawyer |
| **Data Protection Commission registration** (Act 843) | Public launch | You |
| **Meta Business verification** and a real WhatsApp number | WhatsApp ticket delivery to the public | You |
| **Independent security review** | Real money | You commission it |
| **Ghana Card checks for the first organizers** | First payout | You or a delegate |
| **Name, trademark, domain** | Public branding (deferred, section 16.2) | You |
| **Support and an emergency contact** | Launch | You |
| **Apple Developer and Google Wallet issuer accounts** (D-164) | Wallet passes in Slice 2 | You |
| **Insurance for event cancellation** | Larger festivals | Later |

---

## 15. Out of scope for version 1 (later, in this order)

1. **Squad (group) tickets.** *Crew of 4 ships at launch as four tickets with the fee per person (D-152).* Duo, trio and other bundles, with the saving shown in plain numbers (Tidal Rave shows "from GH¢ 400 down to GH¢ 300 per raver"). Every person still gets their own QR. The data model already carries `admits_count`.
2. **Face-value resale ("Return to pool").** A buyer who cannot attend returns the ticket, it is revoked and offered to the next person at face value. The seller is refunded the ticket price (fees non-refundable; out of scope at launch, D-122). (The 70/30 uplift-sharing idea from the Drive docs is dropped for now.)
3. **WhatsApp Flows** (rich in-chat UI beyond reply buttons; launch uses buttons and short lists per D-56).
4. **USSD** (dial a code to buy on a simple phone), through a licensed provider.
5. **Host pages and follow** (`/@brand`), city guides, promo codes, ambassador links with commission, message blasts, vendor and sponsor booths.
6. **Foreign cards and currencies** for the diaspora, with the extra card cost considered. Apple Pay and Google Pay depend on what Paystack Ghana supports.
7. **VIP tables with group-split payment.** **Not at launch (D-154):** there is no "VIP Table" tier; VIP is a normal ticket type (one admission, normal booking fee). A group-split VIP table would need its own fee design (the Drive docs' capped fee used Hubtel, which is not in version 1).
8. **Native scanner (Expo)** with local gate sync and rugged hardware; **native buyer apps** for iPhone and Android. (Apple and Google Wallet passes are **at launch**, D-44, D-96, D-164; passes set `sharingProhibited`.)
9. **Payout ladder** (early partial payouts for proven organizers, instant payouts with a fee), **Host Pro subscription**, **cashless bars**, e-VAT integration, a licensed payments business.
10. **Event insurance** for big festivals.

---

## 16. Open questions

### 16.1 Needed before Slice 1 starts
1. **Closed (D-166):** the HTML board is the design source; Figma catches up when the plan limit allows and the owner says go.
2. **Refund reserve:** **closed (D-160):** 1% of ticket value to start; card part held 14 days for organisers without 3 clean paid events.

### 16.2 Needed before real money
3. **Business status:** Is the company registered? Is a TIN issued? Is Data Protection Commission registration started? Is there a Paystack account yet, and which type? Has a WhatsApp Business account been applied for?
4. **Paystack MoMo Charge** on our account for WhatsApp buying (D-57).
5. **Real WhatsApp number, display name, and Meta business verification** (D-62).
6. **Utility template wording** after production domain exists (D-62).
7. **Support contacts (D-55):** real support WhatsApp number and help/press/privacy emails (placeholders until owner provides).
8. **When to add the support admin role** (D-47): timing and named people.
9. **Buyer refund default:** **Closed (D-153).** One rule: refunds only for a cancellation or a date change the buyer can't attend; no organiser choice, no 48-hour option.
10. **Dropped from version 1:** 105% platform credit instead of cash refunds, and the 70/30 resale-uplift split. Are you happy with both being dropped?
11. **ID photos:** do we store Ghana Card images, or only record that a person checked them?
12. **15-second QR mode:** **Closed.** No 15-second mode ships; 30-second rotating QR only (D-123).
13. **First organizers and first event:** who are the first 10 to 20 organizers, and what is the date and size of the first real event? This sets the timeline.
14. **Diaspora and foreign cards:** are they needed for the first event? If yes, we must first confirm what Paystack Ghana supports.
15. **Name, trademark, and domain** (deferred from Slice 1): Is "My Ticket" final? Search name, `.gh` domain, and social handles before public branding.
16. **Paystack — closed in part (D-168, D-169, email 2026-12-01):** collect into main account and pay organisers by Transfer — **confirmed**; API Transfers with confirmation off (no per-transfer OTP) plus approval URL — **confirmed**; Transfers in test mode for GHS — **confirmed**; MoMo refunds to the same wallet — **confirmed**; Paystack MoMo network **3–5 working days once sent** — **confirmed**; **customer promise up to 14 working days** (owner 2026-12-01, D-169); no Paystack reserve/rolling hold on the account — **confirmed**.
17. **Paystack — still open (D-168):** written sign-off on the **72-hour hold** after the event (Paystack asked how long funds are held); **real Transfer limits** (GH¢50,000 / GH¢250,000 / GH¢500,000 questioned by Paystack — treat as unverified until confirmed); whether IP whitelisting can be skipped safely while we have no fixed IPs; **card refund timing** (not in Paystack email); **MoMo network coverage** for Resolve Account Number; **Ghana Card** check via Paystack identity verification API.
18. **Paystack Resolve Account / identity (D-126, D-168):** Resolve Account Number works for checking names; Ghana Card via identity API — **not confirmed**.
19. **Act 987 / BoG Notice No. 43 legal review** of holding organisers' money before live payouts (D-144, D-31, §4.6). Payout release stays off until this clears (ad14 "Payout release" off by default). **Proposed (not built):** production env `PAYOUT_RELEASE_RULE_ENABLED=false` until legal review passes; release job no-ops when false (ad14 switch mirrors it).
20. **Paystack MoMo name lookup** — superseded by item 18; use Resolve Account Number where applicable.
21. **Legal review** of keeping fees on late and duplicate payments (D-122, with D-50).
22. **Multi-day details (D-113):** transfer cut-off before the first covered session, and per-day refund share.
23. **Email-code limits:** 3 tries, 60-second resend (to confirm).
24. **Bank payout minimum (N5):** should bank payouts wait until the amount is above a minimum (a bank Transfer costs GH¢8)?
25. **Telecel Cash and AT Money approval steps** for the waiting screen (S24, uncertain), and the fee for a debt pay-back by MoMo or payment link (db3 shows it as "to confirm").
26. **Supabase free staging projects** may pause when idle, which would stop pg_cron (N10, uncertain current rule): check, and keep staging active or move it to Pro.
27. **Who freezes after an unpaid debt (D-147 vs D-133):** automatic after 14 days, or the owner from ad15? Screens show the owner.
28. **Stand-in email for WhatsApp buyers** (S25): the address format on our domain, agreed with Paystack.

---

## Appendix A. Superseded values

Where an older document disagreed with a locked decision, the locked decision won. Older values are kept here so nothing is lost. "Blueprint" means the Master Project Blueprint. "Cluster A" means the four competitor research documents. "Cluster B" means the four fee, payout, QR, trust and refund documents. (Together, Cluster A and B are the eight newer Drive documents.)

| Topic | Old value (document) | Now |
|---|---|---|
| **Fee, 500+ guests** | "Flat 2.5% to 3.5% all-in" (Blueprint section 3); **3.5% all-in**, about 1.55% net (Cluster B) | **Superseded 28 Nov 2026:** was **5% all-in** (D-04); now **6% + GH¢1 + Paystack 1.95%** all-in (D-35) |
| **Fee, under 500 guests** | 0% platform plus 1.95% Paystack, buyer pays (all documents) | **Superseded 28 Nov 2026:** was free platform under 500 capacity (D-03); **same paid formula for all sizes** (D-35) |
| **Fee, SPEC v1 (28 Nov, D-04)** | **5% all-in**, one price; under **500** guests: platform **0%**, buyer pays Paystack only | **6% + GH¢1** per ticket + **Paystack 1.95%** on subtotal, one all-in price (D-35) |
| **Fee (28 Nov D-35)** | **6% + GH¢1** per ticket + Paystack 1.95% | **6% + GH¢1.50** all-in, email/WhatsApp included (**D-38**); Paystack inside all-in (**D-39**) |
| **Free event cost (SPEC v1)** | Free events: no platform fee of any kind | **100** free; **101+** **GH¢0.50**/ticket packs (**D-40**). WhatsApp claims are free (**D-71**) |
| **Free packs (D-36)** | **GH¢1** each, **GH¢0.50–GH¢1** TBD; WhatsApp **GH¢3** | **D-40** |
| **WhatsApp per-ticket (paid)** | Separate **GH¢3** charge | Included in paid ticket fee (**D-38**) |
| **Organiser cancel refund** | Full refund **including fees** | **Ticket price only**; fees non-refundable (**D-41**) |
| **Postponement** | 14-day refund window; auto-cancel 30 days | **Date change:** keep or refund (ticket price) **14 days**, default **keep** (**D-42**) |
| **Backup lock** | 5 wrong codes → 1 minute lock | **5 minutes**; QR never locked; organiser unlock (**D-46**) |
| **Diaspora fee** | 3.5% platform plus 3.0% FX spread, about 6.5% all-in (Blueprint, Cluster B) | **Not in version 1.** To be re-priced when added |
| **VIP table fee** | 3.5% capped at GH¢ 250 per table via Hubtel; international cards pass-through plus GH¢ 250 cap (Blueprint, Cluster B) | **Later.** Not built; fee to be redesigned |
| **Resale fee** | Face value free; 70% promoter and 30% My Ticket on any uplift (Blueprint, Cluster A and B) | **Face value only, later.** The 70/30 split is dropped |
| **Host Pro subscription** | GH¢ 500 to 750 per month at 0% fee (Cluster A and B) | **Later,** not decided |
| **Instant payout fee** | 1.5% for instant T+0 payouts (Cluster B) | **Later** |
| **Payouts at launch** | 100% held until 24 hours after the event end for **everyone** for the first 6 months (Blueprint, Cluster B) | **Superseded 28 Nov 2026:** was 24h hold new / next-day verified (D-06, D-07) |
| **Payouts, SPEC v1 (D-06/29)** | Mode H hold 24h after event / Mode S split; hold in main account | **Hold in the main account, paid by Transfer 72 hours after the event (D-144, D-145)**; GH¢3,000 total until clean event then GH¢10,000 per event, limit requests; next-day split dormant (D-149). *(Was Paystack split, D-49, until 1 Dec 2026)* |
| **Payout ladder** | Tier 2: 50% drawdown from 7 days before; Tier 3: up to 70% advances to vendors with a 20% to 30% reserve and cancellation insurance (Blueprint, Cluster B) | **Later.** Replaced by held payouts after the event, caps, and clean-event gate (**D-144**, D-151) |
| **Foreign-currency custody** | Hold USD, GBP, EUR unconverted in separate sub-accounts (Blueprint, Cluster B) | **Not in version 1** (cedis only) |
| **QR rotation** | **15 seconds** (Blueprint, Fee Schedule, Combined, Trust, Anti-Fraud); later **30 seconds** default with optional 15-second mode | **30 seconds only**, no 15-second mode (**D-123**) |
| **Clock tolerance** | Plus or minus 30 seconds as 15-second slices, two back and two forward | One slice either side (**D-123**) |
| **Auto-brightness on the pass** | The pass raises screen brightness automatically | **Not possible in iPhone Safari.** A bright card and an instruction instead |
| **Inventory lock** | Upstash Redis Lua script (Blueprint) | **Postgres functions with row locks** |
| **Background jobs** | Trigger.dev or Inngest (Blueprint, Cluster B) | **Inbox and outbox tables with a minute worker** (Supabase `pg_cron` and `pg_net`) |
| **Payment recheck timing** | At 15, 30, 60, 180 and 300 seconds (Blueprint) | The page checks every few seconds while the buyer waits; the **worker re-checks every minute** for the first minutes, then hourly |
| **Edge layer** | Cloudflare Workers for rate limiting and queueing (Blueprint) | Database rate limits plus Turnstile. Cloudflare is used for R2, Turnstile and DNS |
| **Hosting** | "Vercel and/or Cloudflare" (Blueprint); later **Vercel, London** (D-10) | **Cloudflare Workers (Next.js via OpenNext)** (**D-63**) |
| **Repo layout** | pnpm and Turborepo monorepo with web, scanner and shared packages (Blueprint) | **One plain repo** for now |
| **Database access library** | Drizzle (Blueprint) | **Decided in Slice 0** |
| **Scanner** | Expo native app with SQLite from day one (Blueprint) | **Offline scanner page in the web app first;** Expo later |
| **Gate sync hardware** | GL.iNet pocket router, local mesh sync under 1.5 seconds, a US$1,500 kit of 6 Android phones, power banks, hand clickers (Blueprint, Cluster B) | **Later,** with the native scanner. Version 1 limit in section 7.6 |
| **Gate login** | 6-digit event gate PIN (Cluster A and B) | Signed, expiring, revocable **link** per event per person, plus a one-time code on first open (D-120; no PIN) |
| **Payment partners** | Hubtel for VIP MoMo; Arkesel for USSD and SMS (Blueprint) | **Not in version 1.** Paystack only |
| **Checkout channels** | WhatsApp Flows and USSD in the first release (Blueprint) | **WhatsApp buying** at launch (reply buttons, D-56); Flows later; USSD later |
| **Apple Pay and Google Pay** | In the checkout list (Blueprint) | **Not promised.** Depends on Paystack Ghana support (Open Question 16.2 #11) |
| **Refund credit** | "105% instant My Ticket credit" or 100% cash; default cash after 48 hours (Cluster B) | **Cash refund only.** Credit would be stored value |
| **Refund reserve** | 0.25% platform risk reserve funded from sales (Cluster B) | **1% of ticket value** to start, from the booking fee (D-160) |
| **Kill switch** | Dual control with a passkey and a one-time code from two people (Cluster B) | Admin passkey or authenticator code with a written reason; second approver when a second admin exists |
| **Roadmap and chaos gates** | 90-day week-by-week plan and six chaos gates (Blueprint section 8) | Replaced by the four slices and the "Gate before real money" (section 4.6). The intent of the chaos gates is kept as tests |
| **6-agent studio** | Six specialized AI agents with a three-layer instruction harness (Blueprint) | Cursor cloud agents: builder, then separate reviewer, stacked PRs (section 12) |
| **Card prices** | Seller price on cards, fees shown at checkout | **All-in prices on every card**, with decimals (D-94) |
| **Network name** | AirtelTigo / AT | **AT Money** (D-143) |
| **"No money was taken" copy** | Earlier wording | **"No money has been taken so far"** (D-110) |
| **Gate staff access** | Shared sign-in sheet | Personal revocable link plus a 6-digit code on first open; pack bound to the device; no account (D-120) |

**Kept from the older documents (not superseded):** the 150 KB checkout target; **all-in pricing**; the 8-character backup code; pre-caching (now from issue, D-156; the optional hidden QR is not at launch, S32); Ghana Card KYC before payouts; Act 843 registration; the **14-day date-change keep-or-refund window (default keep)**; 10-minute ticket holds; the organizer dashboard layout; the "steal versus reject" list from the competitor research; PostHog and Sentry.

## Appendix B. Sources merged

- `blueprint.md` (Master Project Blueprint, v1.0).
- `NOTES.md` and `NEW-FILES-REVIEW.md` (study of the Drive folder).
- The eight newer Drive documents, in two near-duplicate clusters, merged once: the four competitor research documents and the four fee, payout, QR, trust and refund documents.
- Competitor crawls (Ayatickets, Aspec Hub, eGotickets, Tix.africa, Eventbrite, Ticketmaster, DICE, Luma) and the Tidal Rave crawl (`crawl/tidalrave/NOTES.md`).
- Figma design notes (`designs/DESIGN-NOTES.md`).
- SokoChat (Big Winner) approved decisions D-03 and ADR-0001 to ADR-0013, its Gate 0 closing record, and its build instructions. **Only patterns were reused. No SokoChat IDs, keys or secrets are in this repo.**
