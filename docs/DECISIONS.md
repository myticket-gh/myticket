# My Ticket: Decision Log

All entries dated **2026-11-28** unless noted. "Locked" means decided with the owner (Outer Space) and overrides any older document. The reasons and detail are in [`SPEC.md`](./SPEC.md). Values replaced in older Drive documents are in SPEC.md, Appendix A.

| # | Decision | Status | Spec section |
|---|---|---|---|
| D-01 | **Web app (PWA) first,** native iOS and Android later | Locked | 2.1 |
| D-02 | **Scanner is an offline black-screen page** inside the web app first; Expo native scanner later | Locked | 2.1, 7 |
| D-03 | **Free events and events under 500 guests:** no My Ticket fee. Buyer pays only Paystack's 1.95% (the organizer keeps 100%). "Guests" means configured capacity | **Superseded** by **D-35**, **D-36** (2026-11-28) | — |
| D-04 | **Events of 500 guests or more: 5% all-in,** shown as one price everywhere. No fixed per-ticket fee, no fee-on-fee | **Superseded** by **D-35** (2026-11-28) | — |
| D-05 | **Prices shown all-in** on the tier, checkout and receipt, written like "GH¢ 250" | Locked | 6.1, 10 |
| D-06 | **New or unverified organizers:** money held until 24 hours after the event ends | **Superseded** by **D-37** (2026-11-28) | — |
| D-07 | **Verified organizers:** next-day payouts. Definition of "verified" to be confirmed | **Superseded** by **D-37** (2026-11-28) | — |
| D-08 | **QR tickets are Ed25519-signed,** rotate every 30 seconds **on-device** after one online open (PWA cache), work offline, with an 8-character backup code. Optional **Fixed QR** per D-34 | Locked | 7 |
| D-09 | **Optional 15-second QR mode** for high-risk shows, switched on by admin | Locked (who switches it: to confirm) | 7.2 |
| D-10 | **One Next.js App Router app on Vercel, London.** Vercel Pro (US$20/month) before the first paying organizer | Locked | 9 |
| D-11 | **Supabase staging and prod projects, London.** Login for all roles. RLS on every table with tests. Agents touch staging only | Locked | 9, 12 |
| D-12 | **Ticket holds and money changes use Postgres functions with row locks.** No Redis | Locked | 5, 9 |
| D-13 | **Inbox and outbox tables with a minute worker** (Supabase pg_cron and pg_net). No Trigger.dev or Inngest | Locked | 9 |
| D-14 | **Paystack with a subaccount per organizer.** Paid only after webhook signature check and a verify call. Idempotent | Locked | 6.3 |
| D-15 | **Meta WhatsApp Cloud API directly** for ticket links, reminders and organizer alerts. Utility templates are charged since Oct 2026. A real number needs business registration | Locked | 8.2 |
| D-16 | **Cloudflare:** R2 for posters, Turnstile on checkout and free claims, DNS and registrar | Locked | 9 |
| D-17 | **PostHog EU and Sentry on free plans,** no personal data sent | Locked | 9, 11 |
| D-18 | **Per-action rate limits** with 429 answers, plus daily caps on one-time codes and messages | Locked | 9 |
| D-19 | **Costs:** about free while building; Vercel Pro US$20 plus Supabase Pro US$25 per month at launch | Locked | 13 |
| D-20 | **Design:** Syne, Inter, JetBrains Mono; Paper #F7F2EA, Ink #16120E, Ember #D9441E, Gold #F0B323, Forest #0E5A3A; pure-black scanner; no purple gradients, no glass or blur | Locked | 10 |
| D-21 | **Product:** guest checkout; MoMo first (MTN, Telecel, AT), then cards | Locked | 3, 9 |
| D-22 | **Later, in this order:** squad tickets, face-value resale, USSD, native apps | Locked | 15 |
| D-23 | **Build order:** (1) event page and MoMo checkout, (2) signed QR tickets, (3) offline scanner page, (4) organizer payouts (Mode A) and refunds | Locked | 4 |
| D-24 | **Working rules:** propose before build; stacked PRs; builder tests then reviewer; fresh preview links; staging only; no production without approval; no secrets in chat; budget CI and build minutes; lock design before screens; label sample data | Locked | 12 |
| D-25 | **My Ticket is kept separate from SokoChat** (own GitHub organization `myticket-gh`, own accounts and keys) | Locked | 9.4 |
| D-26 | **One plain repository first;** multi-app layout only when the native scanner arrives | Adopted (from the stack discussion) | 9.3 |
| D-27 | **Cancellation policy:** organizer cancels means a 100% refund including fees; postponement opens a 14-day refund window and auto-cancels after 30 days; a ticket that will not scan is never the buyer's fault | Adopted from Drive documents and chat | 6.4 |
| D-28 | **Cash refunds only in version 1.** The 105% platform credit is dropped because it would be stored value | Proposed, to confirm | 6.4 |
| D-29 | **Escrow is built as two payout modes** (held in My Ticket's Paystack balance for new organizers, split for verified), pending a lawyer's opinion. Fallback: next-day payouts for all with caps and a reserve | **Superseded** by **D-37** (2026-11-28) | — |
| D-30 | **Ghana Card KYC (by hand first) and matching payout name** before any organizer payout | Adopted from Drive documents | 11.4 |
| D-31 | **No real money** until business registration, Paystack Registered Business, lawyer sign-off, DPC registration, security review and the owner's written approval | Adopted | 4.6, 14 |
| D-32 | **Ticket email on payment confirmation via Resend** (free tier at launch; Cloudflare Email Sending is a possible later switch). Email includes event details, a secure magic link to the live ticket, the backup code, and an Add to Wallet button. It does **not** include the rotating QR; it tells buyers to open the ticket once before leaving home. **Day-of reminder** (email + WhatsApp) repeats that nudge | Locked | 8, 4.2 |
| D-33 | **Offline ticket pass:** opening the ticket once online saves it in the **PWA cache**; the rotating 30-second QR is then generated **on-device** with no internet. The scanner verifies the Ed25519 signature **offline in under 1 second**. Fallbacks: 8-character backup code, or name + phone lookup at the gate | Locked | 7, 4.2, 4.3 |
| D-34 | **Rotating QR defeats screenshot resale** by design (anti–fake-seller fraud). Organizer setting **Fixed QR** for small/low-risk events: **OFF by default**. When on, a **static** QR works from a screenshot but is **single-use**—first scan marks it used; later copies get **amber/red ALREADY SCANNED** with the original scan time | Locked | 7, 6.5, 3.2 |
| D-35 | **Paid tickets:** buyer pays **6% + GH¢1 per ticket** platform fee, **plus Paystack 1.95%**, shown as **one all-in price**. Organizer receives the listed ticket price. Example: GH¢100 ticket → platform GH¢7, subtotal GH¢107, Paystack ~GH¢2.09 → buyer ~**GH¢109.09** | Locked | 6.1, 0, 13 |
| D-36 | **Free events:** guest always pays **GH¢0**. First **100** free registrations per event are **free for the organizer** (email + in-app QR). Above 100: organizer buys **MoMo packs** upfront at **GH¢0.50–GH¢1** per extra ticket before more registrations open (default **GH¢1**; exact price TBD in range). Allowance may rise to **300** later from usage. **WhatsApp ticket delivery** is an optional paid add-on at **GH¢3** per ticket | Locked | 6.1, 8 |
| D-37 | **Payouts — Mode A (now):** Paystack **split** to organizer subaccount, **next working day**; new-organizer **GH¢3,000** sales cap until **one clean event** (ended, not cancelled, no open refund/dispute **72h** after); **GH¢10,000 per-event cap** for all at first; **slice of platform fee** to refund reserve; organizer **liable** for refunds, recovered from later payouts. **Mode B (later):** collect to main **Registered Business** account, **Transfers** pay net **24h after event** for new hosts; needs registration, Paystack upgrade, lawyer sign-off on holding third-party funds (incl. **BoG Notice 43**, 6 Nov 2026). **Event locks payout mode at first paid ticket.** Paystack: GH **subaccounts cannot hold funds** (support 10 Nov 2026); Transfers **GH¢1** MoMo / **GH¢8** bank | Locked | 6.2 |