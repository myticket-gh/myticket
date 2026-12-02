# Slice 2 — Signed QR tickets

Status: built on `build/004-qr-tickets`, from `build/001-foundations` at `087b6a0`. Committed locally. Not pushed. No pull request, no live service.

This file is the build contract. `docs/SPEC.md` section 4.2 and section 7 win over the design-board slice row when they disagree. The owner update (no Apple Developer account yet) wins over the wallet lines in SPEC 4.2, 7.1, 8.1 and D-96 until the flag and credentials exist. Disagreements are listed at the end and not silently picked.

## Goal

After a payment is verified, or a free ticket is claimed, the buyer gets one signed ticket per person. They open an unguessable page once while online. After that the page and the QR work with no signal. The QR is the thing they show at the gate. Adding the page to the home screen is the way to keep it. Wallet passes are optional and hidden until they can actually be created.

## In this slice

- Issue tickets only after verified payment (`issued`, `late_paid`, and a replay of those) or a successful free claim. Reuse Slice 1's paid hook. A pack purchase (`pk_` reference) does not issue event tickets.
- One row per person. Quantity times `admits_count`. A crew of 4 is four tickets. The first name is the name on the order. The rest are `Guest of {name}` (SPEC 3.1 step 10, S16).
- Issuing twice, including a retried webhook, returns the same rows. Unique `(order_id, seq)`.
- Signed QR. Default rotates every 30 seconds on the phone. Fixed QR when `events.fixed_qr` is true (still signed, does not rotate). There is no 15-second mode (D-123).
- Order page `/c/{reference}` shows the real tickets. That reference is the Slice 1 payment reference (`mt_` plus 128 bits, or `free_` plus the order id). It is not a sequential number.
- Per-ticket page `/pass/{token}`. The token is 16 random bytes, base64url, not the database uuid.
- Backup code, 8 characters, hidden behind "Show backup code" (S19).
- PWA: service worker plus Cache API plus local storage, so one online open is enough for airplane mode. Add to Home Screen is the primary offline instruction (SPEC 7.2).
- Clock offset measured on that online open (SPEC 4.2 acceptance 7).
- Confirmation email through the outbox, provider Resend (D-32). Mocked in tests. No rotating QR in the email.
- WhatsApp message carries the real `/c/{reference}` link and the event poster only when that poster is already an `https` URL. No QR image (SPEC 8.2, S20).
- Day-of email and WhatsApp nudge to every buyer who has that channel (SPEC 4.2 acceptance 8, S27). A chat that replied STOP does not get the WhatsApp nudge. Email still goes out.
- Find my tickets: one-time 6-digit code by WhatsApp or email (D-52). The ask and the miss look the same.

## Not in this slice

| Item | Why it waits |
| --- | --- |
| Scanner, gate pack, camera, green/red/amber verdicts, ALREADY SCANNED, name and phone search, five-wrong-code lock | SPEC 4.3. Acceptance 2's "screenshot shows amber ALREADY SCANNED" is a gate verdict. This slice only displays the static QR on a Fixed QR event. |
| Refunds, payouts, Paystack Transfer | SPEC 4.4. |
| Ticket transfer, including the claim code and the 1-hour cutoff | SPEC 4.2 Includes does not list it. The design-board slice row does (t1–t4, t4b, D-43, D-114). The journey (SPEC 3.1 step 10) describes the rule. Left out of this build. A transfer would mint a new key pair and bump the revocation counter (D-156) when it is built. |
| Waitlist offer | Design-board slice row lists it. SPEC 4.2 does not. Slice 1 already deferred it. |
| Reminders at 24 hours and 2 hours | SPEC 3.1 step 8 and the table in 8.2. SPEC 4.2 Includes names the day-of nudge only. |
| Organiser control that locks Fixed QR once sales start (m18, S18) | This slice reads `events.fixed_qr`. It does not add the organiser screen. |
| Apple Wallet and Google Wallet buttons | Owner has no Apple Developer account. See Wallet below. |
| Public list of ticket public keys | That list would enumerate tickets. Slice 3's gate pack is the place public keys are handed to a scanner (SPEC 7.3). |

## Screens

- **s07 order pass** (`/c/{reference}`). Heading "You're in" stays, so the existing checkout check still passes. Under it: the event title, a white QR card, a countdown ring when the QR rotates, "Turn your brightness up and show this live screen", Add to Home Screen steps, and "Show backup code". Several tickets are a list. One QR is on screen at a time. The list rows share one grid: number, then name.
- **Per-ticket pass** (`/pass/{token}`). The same card for one person.
- **Example pass** (`/tickets/example`). Labelled Example. Worst-case names: 60 characters with no spaces, a non-Latin name, an emoji name, and ten tickets. Not a real ticket and not a real private key from the database.
- **Find my tickets** (`/find`, fm1). Contact, choice of WhatsApp or email, then a code box. No SMS.

Ticket pages are `noindex`. They are secrets, not marketing pages.

The pass has one `h1` when it is the whole page. Inside confirmation the pass headings are `h2` so the page keeps a single `h1`.

## Signing

D-156 wins over the older line in SPEC 7.1 that signs the fixed fields with an event private key. Each ticket has its own Ed25519 key pair, created when the ticket is issued.

- The phone signs. The server does not mint a new QR every 30 seconds.
- Library: `@noble/ed25519` (audited, pure JavaScript). WebCrypto Ed25519 works on this machine's Node, and on current Cloudflare Workers, but D-156 says older iPhone Safari may not have it. One library keeps the phone and the server on the same bytes. **Uncertain:** a very old iPhone that also fails this library has no second fallback in this slice.
- Message: `M1|{token hex}|{window}|{revocation}` encoded as UTF-8.
- Window: `floor((phone time + stored offset) / 30000)`. Fixed QR uses window `4294967295` and ignores the clock.
- A checker accepts the current window and one window either side (SPEC 7.2). A window older than that fails. Any edited byte fails.
- QR text: base64url of `M1` (2 bytes) + token (16) + window (uint32) + revocation (uint16) + signature (64). Error correction M. Quiet zone of 4 modules. Dark modules `#16120E` on a white plate `#FFFFFF` in both themes. The plate is never themed.
- The wrapping key that encrypts each ticket private key, and each backup code, is AES-GCM. The key id is `TICKET_KEY_ENCRYPTION_KID`. The keys are `TICKET_KEY_ENCRYPTION_KEYS` as `id:base64` pairs of 32 bytes. Old tickets decrypt with the id stored on the row, so a new id rotates encryption without re-signing. Staging and production refuse to issue if the current id is missing. Local and test can use a stand-in key that is not a secret and must never be set in staging or production.
- Private keys are returned only to the holder of the unguessable link, on the pass response, so the phone can sign offline. They are not in the email, not in WhatsApp, and not in a public JSON index. No sign-in is required (D-156, owner fix round). Whoever has `/c/{reference}` or `/pass/{token}` holds the ticket. The Slice 3 gate marks it used on the first scan. Forwarding the link forwards the ticket until that scan. Ciphertext lives in `ticket_secrets`, not on `tickets`, so a later select grant on `tickets` cannot expose it.
- `ticket_verify_material(token)` returns one ticket's public key, revocation, and fixed-QR flag to `service_role` only. It does not list an event. Slice 3 will call it. There is no HTTP route for it in this slice.

## Wallet

The pass works with no wallet at all.

- **Apple Wallet** is behind `APPLE_WALLET_ENABLED`. Unset or anything other than `true` is off. While off, the page, the email, and the pass route do not mention Apple Wallet. The route answers 404. A pass.json builder exists and is tested, but a button is shown only when the flag is on, the certificate env vars are set, and a signed `.pkpass` can be produced. This slice does not sign a `.pkpass` and does not show the button. An unsigned file would be a broken button.
- **Google Wallet** needs no paid account. The issuer account in the Google Pay & Wallet Console is free. It is not the Google Play USD 25 developer fee, and it is not Apple's yearly fee. It still needs a Google account, an issuer id, and a Cloud service account key. The key can be `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON` or the separate email and private-key pair. Until the issuer id and one of those credential forms are set, the button and the email link are absent. When they are set, the event ticket class is created idempotently (an existing class is kept), and the link is a real `https://pay.google.com/gp/v/save/` JWT (RS256) with no ticket private key. The button is Google's official artwork. A multi-day event gets no wallet barcode (D-113). Tests use a key created in the test process. That key is not committed.

## Email, WhatsApp, nudges

- Outbox channel `email`, template `ticket_confirmation`. Claimed with `FOR UPDATE SKIP LOCKED`, status `leased`, 60 second lease, same shape as WhatsApp. A failed send stays leased so two workers cannot both deliver it. Unique on channel + template + order id for `ticket_confirmation` and `day_of_nudge`.
- Resend is called only when `RESEND_API_KEY` and `RESEND_FROM` are set. Otherwise the row stays pending. Tests mock `fetch`.
- The email has the event title, when and where, the tier, the order reference, the magic link, each backup code, and the sentence to open the ticket once before leaving home. It tells the buyer to add the page to the home screen. It does not include Add to Wallet unless a real wallet link exists. It does not include a QR.
- WhatsApp keeps "This is not a QR code" and the `/c/{reference}` path.
- Day-of rows are inserted by the existing minute worker. Africa/Accra calendar day. One row per channel per order.

## Find my tickets

- `POST /api/tickets/find` body cap 4 KB. Over the cap is 413 before any lookup. Rate limit 5 per 10 minutes per IP. A database error is 503, not a guess.
- The success text is always "If we have tickets for that contact, we sent a code." It does not say whether the contact exists.
- The code is 6 digits, stored as a hash, expires in 10 minutes, and dies after 5 misses. The check returns links only for that contact.

## Data

New migration only. Do not edit a migration that already ran.

- Columns on `public.tickets` for seq, event, tier, holder name, public token, public key, encrypted private key, key id, encrypted backup code, revocation, fixed QR, issued time.
- `public.ticket_recovery_codes` granted to `service_role` only. RLS on. No policy for `anon` or `authenticated`.
- Functions are `security invoker` with `search_path = ''`. Execute granted to `service_role` only.
- `anon` and `authenticated` lose table privileges on `public.tickets` so a signed-in organiser cannot read ciphertext. Guests use the service-role pass route, which checks the unguessable token.

## Acceptance

1. One paid seat, one row. A second mark-paid does not add a row. A crew of 4 creates four rows.
2. The default QR changes every 30 seconds and the countdown uses tabular numbers. Fixed QR does not change with the clock. The amber scan verdict is Slice 3.
3. A tampered code fails. A rotating code two windows old fails. One window either side passes.
4. After one online open, reloading the example pass with the network off still shows the QR.
5. Backup code alphabet has no 0, O, 1, or I. It is hidden until the button is pressed. It is in the email.
6. Email is queued on issue and sent through the outbox. No QR picture. Home-screen sentence instead of a dead Add to Wallet link.
7. The pass stores server time minus phone time and signs with that offset.
8. On the event's Accra calendar day, each buyer gets one email nudge and one WhatsApp nudge, and a second worker minute does not duplicate them.

Also: live Postgres tests run as `service_role` against a migrated local database, with Resend and wallet HTTP mocked. A missing grant fails those tests. Every new public POST caps its body. Screens hold together from 320×568 through 568×320 and up to 2560, in light and dark, and axe WCAG 2.2 AA is clean. The QR plate stays white.

## Env names

The owner sets these. Values stay out of the repo.

- `TICKET_KEY_ENCRYPTION_KID`
- `TICKET_KEY_ENCRYPTION_KEYS`
- `RESEND_API_KEY`
- `RESEND_FROM`
- `APPLE_WALLET_ENABLED` (off unless the value is exactly `true`)
- `APPLE_WALLET_PASS_TYPE_ID`
- `APPLE_WALLET_TEAM_ID`
- `APPLE_WALLET_SIGNER_CERT`
- `APPLE_WALLET_SIGNER_KEY`
- `APPLE_WALLET_WWDR_CERT`
- `GOOGLE_WALLET_ISSUER_ID`
- `GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL`
- `GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY`
- `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON` (the whole service-account JSON key file; an alternative to the email and private-key pair)

`APP_ORIGIN` is optional. Links otherwise use `https://myticket.gh`. `APP_STAGING_ORIGIN` is optional. When it is an https origin, the Google save link lists it next to `APP_ORIGIN`.

## Uncertain

- Ed25519 on older iPhone Safari. This slice uses `@noble/ed25519` so it does not depend on WebCrypto. Not yet tried on a physical phone.
- Google's issuer signup can ask for a business profile. The API itself has no fee. Confirm the console steps when the owner opens the account.
- Whether the day-of nudge should be a morning send or "fixed hours before doors" (SPEC 8.2 says either). This slice uses the Accra calendar day, sent by the minute worker the first time it runs that day.
- Transfer cutoff for multi-day events is already marked "to confirm" in SPEC 7.1. Transfer is not in this slice.

## Disagreements kept visible

- SPEC 4.2 and 8.1 say the email includes Add to Wallet. The owner has no Apple account, and a dead button is worse than a missing one. The email says to add the page to the home screen instead, until a real wallet link exists.
- D-96 and D-164 say to show wallet buttons and to open the Apple and Google accounts before Slice 2. The owner update overrides the buttons. The Apple account is an owner item, about US$99 a year.
- SPEC 7.1's event-key signature is older than D-156. The ticket key signs the QR.
- The design-board slice row includes transfer and a waitlist offer. SPEC 4.2 does not. They are out.
- The architect notes once say the chat gets a QR image. SPEC 8.2 and S20 say a poster thumbnail and a link, never a QR picture. The link wins.
- taste-skill and the locked Ember swatch `#D9441E` do not override the button fill already shipped, Ember Deep `#B93A19`.
- nextjs-on-cloudflare prefers vinext for a new app. This app stays on OpenNext.
- D-13 prefers pg_cron. The minute worker is already a Cloudflare cron trigger, which the free plan allows. This slice uses that worker. It does not add Queues, Durable Objects, or Redis.
