# Spec 002: Slice 1 Part A — Event page and web checkout

**Status:** Building on branch `build/002-event-checkout` (from `build/001-foundations`). Test mode only. Not deployed.
**Sources:** [`docs/SPEC.md`](../docs/SPEC.md) §2.8, §4.0–4.1, §6.1, §6.3, §10; [`docs/DECISIONS.md`](../docs/DECISIONS.md); [`specs/001-foundations.md`](001-foundations.md); design board v13.1 and [`design/v13.1/FLOW-MAP.md`](../design/v13.1/FLOW-MAP.md).

Part A is the **website**. WhatsApp buying is Part B and is not in this spec.

Nothing here is allowed to touch production, the live Supabase project, the sokochat org, a Cloudflare paid plan, or real Paystack money. Sample events are labelled **Example**.

---

## 1. What this slice is

An organiser can sign up, create a simple event, publish it, and (for a paid event) save a **Paystack test** payout recipient. A guest can open `/e/{slug}` on an iPhone, choose tickets, and check out with Mobile Money or a card in **Paystack test mode**. Money is stored in **pesewas**. A payment counts only after a signed webhook and a verify call. Free tickets can be claimed with a phone check and Turnstile.

## 2. Done when

These match SPEC §4.1, with WhatsApp removed (Part B):

1. An organiser can create and publish an event, and the public page has a shareable link and a 1200×630 share card.
2. The same all-in price shows on the tier, in checkout, and on the confirmation. GH¢100 → **GH¢109.64**. GH¢250 → **GH¢271.80**. The organiser’s share is the ticket price.
3. A guest can pay with three fields only: **Name on ticket**, phone, email (D-155).
4. 50 buyers racing for the last 5 tickets: **exactly 5** succeed.
5. A hold lasts 10 minutes, then the tickets go back on sale.
6. Paid only after the webhook signature is valid **and** Paystack verify confirms amount, currency, and reference. A forged webhook gets **401**. A replay changes nothing.
7. If the webhook is lost, the confirmation page and the minute worker still complete the payment.
8. A late payment issues the ticket if stock and the cap allow; otherwise the **ticket price** is refunded and fees are not (D-110, D-122). A second successful charge is refunded **in full, fees included** (D-162). Checkout says “No money has been taken so far.” Closing checkout keeps the hold (D-98).
9. A free ticket needs a confirmed phone, Turnstile, and a per-phone limit (D-40, D-61).
10. The page works on iPhone Safari at 320–430px. Checkout JavaScript stays small (target under 150 KB for our checkout code). No login wall on the public page.
11. Sample data is labelled **Example**.

## 3. Screens in this part

| Screen | What the owner should see |
|---|---|
| s16 | After sign-in: free events can go live now; paid events need Get paid |
| c1 | Short create form: poster, title, start and end, venue, one or more tiers |
| me1 | My events: drafts and live |
| m0 | Manage event hub |
| m15 | Public or private, and capacity |
| m3, m4, m5 | Coupons: list, create, detail and turn off (D-75) |
| s11 | Free-ticket allowance (first 100) and pack prices |
| s17, s18, gp1 | Get paid: save a test recipient, status, needs a fix |
| b1 | Public event page |
| sk2 | Loading skeleton |
| b1h | “Tickets held · Continue” after checkout is closed |
| b3 | Share sheet and the share card |
| ev1 | Sales ended |
| ev5 | Private link |
| ev6 | Bad link |
| sp1 | Organiser is at their sales cap |
| s03 | Choose tickets, including Crew of 4 (D-152) |
| s04 | Guest checkout. MoMo first, card second |
| s04c, s04d | Coupon applied, or not accepted |
| tw1, tw2 | Hold almost over, one extension |
| s05, s05b, s05c, s05g | Waiting, not approved, still checking, payment already open |
| s04b | Card via Paystack’s test popup |
| s06, s06a | Confirmed (iPhone / Android). Live QR and email are Slice 2, so this screen does not pretend the pass is ready |
| s06L, s06R | Late success, or ticket-price refund |
| s10, es4 | Simple sales, or empty |

**Out of these screens:** promoter links pl1 and pl2. Discover, Featured, festivals, waitlist, refunds and payouts as products, WhatsApp, live QR, ticket email.

## 4. Money rules (locked)

Stored as whole pesewas. GH¢1 = 100.

Booking fee per line: `round(6% of the discounted ticket) + GH¢1.50 × people` (D-38, D-152).  
Buyer total: round the subtotal up so Paystack’s 1.95% is inside the price (`subtotal ÷ 0.9805`) (D-39).  
The payment fee is worked out **once** on the order subtotal.

Golden results (pesewas in brackets):

| Case | Buyer pays |
|---|---|
| GH¢100 | GH¢109.64 (10964) |
| GH¢250 | GH¢271.80 (27180) |
| GH¢225 | GH¢244.77 (24477) |
| 2 × GH¢250 | GH¢543.60 (54360) |
| 2 × GH¢250 with 10% off | GH¢489.55 (48955) |
| GH¢250 with 20% off (GH¢200) | GH¢217.75 (21775) |
| Crew of 4 at GH¢900 | GH¢979.09 (97909) |

A GH¢0 ticket (free tier or 100% coupon) has no booking fee and no payment fee, and uses the free allowance (D-115). A discount cannot be more than the ticket price.

New organisers are capped at **GH¢3,000** face value across events, including live holds (D-121, D-151). The check happens inside the hold. Late payments may go over the cap; that money stays held. This slice does **not** send payouts.

## 5. How a payment is trusted

1. The buyer taps Pay. The server makes one attempt with a unique reference. A double tap returns the same attempt.
2. Paystack test mode only. A live secret key is refused. No Transfer is ever started.
3. The webhook is checked with HMAC-SHA512 on the **raw** body, compared in constant time. A bad signature is **401** and is not stored as a success.
4. The event is stored in `inbox_events` first. The same Paystack event id does nothing the second time.
5. The server calls Paystack verify and checks amount, currency (`GHS`), and reference. Only then does a locked database function mark the order paid.
6. The browser return URL is not proof of payment.
7. The confirmation page polls, and the minute worker re-checks pending payments, so a lost webhook still completes.
8. Holds and “mark paid” run only inside Postgres functions that lock the tier row (D-12). No Redis.

Refund rows for a late sold-out payment (ticket price only) and a duplicate charge (full amount, fees included) are written by that same function. Calling Paystack’s refund API needs the test secret. Without it, the row is recorded and nothing is sent. This slice does not pay organisers.

## 6. Data we add

Foundations already created empty tables. This slice fills in:

- **events:** venue, start and end, poster, public or private, example flag, free allowance (100), published time. Slug is unique because the link is `/e/{slug}`.
- **ticket tiers:** price in pesewas, quantity, how many people it admits (4 for Crew of 4).
- **holds, orders, order items, payments, coupons, free-ticket packs, payout recipient.**

Organiser A must not be able to read organiser B’s orders, payments, coupons, or packs. Guests can read a **published public** event and its tiers. They cannot read drafts, orders, or phones. Organiser screens show the buyer’s **name**, not their phone or email.

Money functions live in the `private` schema. The public wrappers are not security-definer, and anon cannot call hold or mark-paid.

## 7. Checkout behaviour

- Up to **10** tickets per order, and a crew counts as 4 people toward that 10.
- Hold **10 minutes**. Under 2 minutes, the buyer can extend it **once** (tw1, tw2).
- Closing the sheet keeps the hold (D-98) and the event page shows the countdown (b1h).
- Phone numbers are stored as +233. The prefix list is a hint. The buyer always picks MTN, Telecel, or AT Money (D-167).
- Name on ticket: required, about 60 characters, `autocomplete="name"`.
- Turnstile on paid checkout and free claim. With no Turnstile secret, **staging and production refuse**. Local tests use a stub and say so on screen.
- Coupons: percent or a cedis amount, a use limit, and an expiry. Wrong, expired, or used up shows s04d.
- Free claim: name, phone typed twice, Turnstile, at most **10** free tickets per phone per event, and the event’s 100 free tickets. Past that, the host must add a pack before more claims open. Pack prices use the same fee as a ticket (D-170): GH¢28.56, GH¢55.58, GH¢82.61 and GH¢136.66 for the 50, 100, 150 and 250 packs. Buying a pack is one Paystack test payment. The tickets are added only after Paystack confirms it.

## 8. What is deliberately not here

- WhatsApp (Part B), including a real one-time code by WhatsApp.
- Live QR, Apple/Google Wallet, and the ticket email (Slice 2). Confirmation tells the truth: the pass comes next.
- Promoter links, Discover, Featured, festivals, waitlist.
- Payout Transfers, refunds as an organiser tool, Ghana Card upload.
- Redis, Workers Paid features (Queues, Durable Objects). The minute job stays on Supabase `pg_cron` calling the Worker, which already works on the free plan.

**D-163** says Workers Paid is budgeted. This build was told to stay on the **free** plan and to stop if something truly needs Paid. Nothing in Part A needs it.

## 9. Posters

There is no R2 bucket in `wrangler.jsonc`. Upload checks the file, then stores the **example poster** and tells the organiser that real storage is not configured. No image bytes are written to the repo.

## 10. Secrets the owner must add later (names only)

Set these in `.env.local` or the Cloudflare dashboard. Do not put the values in git.

| Name | Why |
|---|---|
| `MYTICKET_PAYSTACK_SECRET_KEY` | Paystack **test** secret. Live keys are refused. |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Paystack **test** public key for the card popup. |
| `TURNSTILE_SECRET_KEY` | Server check for the bot widget. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | The widget on checkout and free claim. |
| `SUPABASE_SERVICE_ROLE_KEY` | Already used by the worker. Needed for holds and webhooks. |
| `CRON_SECRET` | Already used by the minute worker. |

Until the Paystack and Turnstile values are set, automated tests use fakes, and a **local** server shows a clearly labelled test double. Staging without those secrets does not pretend a payment succeeded.

## 11. Doubts (not guessed)

- **Phone confirm for free tickets.** The spec wants a confirmed phone. WhatsApp (the planned way to send the code) is Part B, and there is no SMS provider. This slice asks the guest to type the number twice and passes Turnstile. A real one-time code waits on Part B or a sender the owner names.
- **Get paid name check.** The real check is Ghana Card versus the payout name (D-126). There is no Ghana Card step yet. A mismatch with the organiser display name shows gp1 as a stand-in.
- **Telecel and AT Money prompt steps.** The spec says these are unconfirmed. The screen only gives steps we were given for MTN, and a short line for the others.
- **Share card format.** The card is 1200×630. It is drawn with the built-in image tool. If a phone’s share sheet wants a different file type, we can adjust without changing the layout.
- **150 KB.** That budget is our checkout code, not the Next.js runtime that Slice 0 already ships. The build records both numbers.
- **Slug.** Foundations made slugs unique per organiser. The public link needs one slug worldwide, so this slice adds that.

## 12. Readability

Every screen in this slice uses the theme tokens in `src/styles/tokens.css` (light, dark, and `data-theme`). Body text, placeholders, errors, and badges must clear WCAG 2.2 AA: **4.5:1** for normal text and **3:1** for large text and UI parts, in both themes.

White on the locked Ember fill (`#D9441E`) is only **4.38:1**, and the dark-mode Ember (`#F0643E`) is about **3.18:1**. Primary buttons therefore use Ember Deep `#B93A19` (`--btn-bg`) with white `--btn-fg` (**5.7:1**). Ember itself stays the brand accent. Gold text uses `--gold-ink`. A badge on a gold fill uses `--on-gold` (`#16120E`), which does not flip in dark mode. Text sits on a solid Paper or Ink surface, not on a poster. The share card is a solid Paper card so it stays readable in a light or dark chat.

Playwright runs axe in **light and dark** on the event page, checkout, confirmation, free claim, sales, and organiser screens.

## 13. Tests

- Golden fee tests, including the coupon and Crew of 4 cases.
- Webhook: forged signature 401, replay no-op, verify required before paid.
- Late and duplicate outcomes.
- Oversell: 50 parallel holds, 5 tickets.
- Hold expiry.
- RLS: organiser A cannot see B’s sales.
- Playwright on WebKit, iPhone-sized, at 320, 390, and 430px, plus an accessibility pass (D-80).
