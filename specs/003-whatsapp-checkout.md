# Slice 1 Part B: WhatsApp buying

Branch `build/003-whatsapp-checkout`, from `build/001-foundations` at `82b30ce` (Part A is already merged).

Part B is the official My Ticket WhatsApp chat (D-56 to D-62, D-71, D-72, D-79, D-155, SPEC §3.1 and §6.3). It uses Part A's holds, `quoteOrder` / `private.quote_order_fees`, orders, Paystack **test** charge, verify-before-issue, idempotency, and the minute worker. It does not calculate a second price.

## In this slice

- Webhook `GET /api/whatsapp/webhook` checks `hub.verify_token` and returns the challenge. `POST` checks `X-Hub-Signature-256` (HMAC-SHA256 of the raw body). A missing or bad signature is 401 and is not stored. Outside local, a missing app secret fails closed.
- Each inbound message id is remembered. Local preview keeps it in memory. With a service role, it is inserted into `inbox_events` (`provider = whatsapp`) and a unique violation is a no-op: no second hold, no second reply.
- Chat, in order: consent (YES) → event by slug or name, or a short list → ticket type with the **same all-in price** as the website → quantity 1–10 → name on the ticket → review and a 10-minute hold → MoMo network (MTN, Telecel, AT Money) on the chat number → the existing Paystack test charge (`startPayment`, channel `momo`). A different MoMo number is not asked yet.
- Free events: **Confirm** in the chat. The WhatsApp sender is the confirmed phone (D-71). No GH¢0.50 charge for a claim started in the chat.
- Paid tickets are issued only by the existing verify path. The minute worker already re-checks pending payments. After a verified payment, one outbox message carries the confirmation link (`/c/{reference}`). No QR picture (Slice 2; SPEC §6.3 also says never a QR picture).
- Templates live in code (`src/lib/whatsapp/templates.ts`): consent, help, stop, start, review, waiting, pay link, ticket link, free ticket, sold out, sales off, rate limit, not found. They are not submitted to Meta yet.
- STOP stores an opt-out and sends nothing else except the STOP reply. START opts back in. HELP gives the placeholder support number.
- 20 inbound messages per phone per 10 minutes.
- The event page shows **Get tickets on WhatsApp**. The link is `https://wa.me/{number}?text={slug}`. If `whatsapp_sales` is off, the link is hidden and the chat points at the website.

## Screens

The chat itself is WhatsApp, not a page we draw. New web UI:

- Event page link, above the sticky Get tickets bar, at least 44px, light and dark, from 320px tall phones through 2560px desktops.
- No new checkout sheet. Pay-by-link opens Paystack or, with no test key, the event page.

FLOW-MAP wa1–wa20 is the target. This slice implements wa1, wa2, wa4, wa5, wa6, wa8, wa9 (waiting copy), wa10, wa13, wa16, wa17 (sales off / not found), and wa20. Replies are plain text (`tier:…`, `qty:…`, `MTN`), not Cloud API buttons yet. See uncertainties for the rest.

## Message rules (D-79)

Reply buttons: at most 3, titles at most 20 characters. A link button is its own message and has one URL. The public number until the owner replaces it is +233 30 000 0000.

## Acceptance

1. A forged webhook is 401 and creates no session.
2. The same message id does not create a second hold.
3. A GH¢100 General ticket reviews at GH¢109.64, from `quoteOrder`, then the hold stores that server total.
4. A local test payment (no Paystack secret) does not mark paid until the buyer replies PAID, and then one ticket-link outbox row exists. A second PAID does not add a second row.
5. STOP blocks further buying until START.
6. An emoji-only name, an empty name, and a name over 60 characters are asked again.
7. The event page link is in the accessibility tree, uses the slug (not the title) in the URL, and axe passes in light and dark on the size matrix.
8. Part A's unit tests stay green.

## Out

Live QR, ticket email, Find my tickets, day-of reminders, refunds, payouts, sign-in codes, and organiser alerts.

## Uncertain

- **Coupons (wa7) and a different MoMo number.** Not built. The review step accepts PAY or CONFIRM. The MoMo prompt uses the chat number only.
- **Pay by link.** The waiting copy mentions LINK. This slice does not start a second Paystack charge from that word, so it cannot hand back a `https://checkout.paystack.com/` URL yet. The event page remains the website checkout.
- **Reply buttons (D-79).** Not sent as WhatsApp button payloads. Titles in the plain-text flow are not capped at 20 characters.
- **wa3 dates.** Slice 1 events have one start time. No date list until multi-day events exist.
- **wa14 waitlist.** `waitlist_entries` is still an empty stub. Sold out says so and does not insert a waitlist row.
- **Poster thumbnail** on the paid message (SPEC §6.3) needs a WhatsApp media upload. This slice sends the title and the link only.
- **Paystack MoMo Charge** on our account is still an open check (D-57). The code calls the existing test charge. Pay-by-link is the fallback.
- **Stand-in email** when the buyer gives none (`WHATSAPP_CHARGE_EMAIL`, default `buyer@messages.myticket.test`) is not agreed with Paystack yet (S25).
- **Telecel and AT Money** handset steps are still unconfirmed in SPEC §3.1. The waiting copy says "Approve the prompt on your phone."
- **wa11 / wa12** decline, timeout, and insufficient funds depend on Paystack's charge result, which the test charge does not simulate per reason. The chat offers LINK and says the hold remains. The website's late-refund path is unchanged.
- **wa15 TICKETS.** Not a command yet. The confirmation link is sent once, after verify. It does not resend a QR.
- **wa18** hold warning is not a separate scheduled template yet. The review message says the hold is 10 minutes.
- Skill files `supabase`, `supabase-postgres-best-practices`, `nextjs-on-cloudflare`, and `workers-best-practices` are not in `.cursor/skills`.
