# Slice 3 — Offline door scanner

Status: implemented on `build/005-offline-scanner`, cut from `build/001-foundations` at `27b69fd`. Not pushed.

Source of truth: `docs/SPEC.md` section 4.3 and section 7, `docs/DECISIONS.md` (especially D-156, D-120, D-46, D-118, D-138), and the local design board `design/v13.1`. This file records how those are built. Where this file and the spec disagree, the spec wins and the difference is marked UNCERTAIN.

## What this slice is

A door person opens one link for one event. They enter a 6-digit code once. The phone downloads a gate pack, keeps it encrypted on the device, and can scan with no signal. The first good scan marks the ticket used. A second scan on the same phone is amber. Two phones that both scanned offline are flagged when they sync. The organiser sees the checked-in count and can revoke a link or unlock a locked keypad.

Payouts, the 30% QR hold, refunds, sales limits, transfers, the waitlist, and zones are out. See Deferred.

## Screens

| Screen | Route | Look |
| --- | --- | --- |
| 6-digit code (sc0) | `/gate/{token}` | Pure black. One code field. |
| Downloading / failed (sc1, sc2) | same | Pure black. Retry stays on screen. |
| Camera (s12) | same | Pure black. Manual lookup stays available if the camera is refused. |
| VALID (s13a) | same | Green `#00C853`, black text, the word VALID. |
| INVALID (s13b) | same | Red `#FF3B30`, the word INVALID, a plain reason. |
| ALREADY SCANNED (s13c) | same | Amber `#FFB300`, black text, the first scan time. |
| WRONG EVENT (sc3) | same | Red, the words WRONG EVENT. |
| Find by name (sc4) | same | Name wraps. Last 4 of the phone. Ask for ID. |
| Backup keypad (sc5) | same | Alphabet with no 0, O, 1, or I. |
| Locked (sc6) | same | Amber. QR still scans. |
| Organiser gate (sc7, sc8, m10) | `/organizer/events/{id}/gate` | Normal organiser theme, not black. |

WRONG ZONE (s13d) is not built (D-48).

The scanner is full-bleed black. It does not use the organiser page width. Tap targets are at least 56px. The word is always shown with the colour (D-92). Sound and a short vibration play when the browser allows them, including when the person prefers less motion, because they are the non-colour cue. Inputs stay 16px. Zoom is not disabled.

## Staff access

D-120. One link is one person and one event.

- The organiser creates a link. The page shows a 6-digit code once. The code is not put in the URL.
- The code expires 15 minutes after it is created. The link itself expires 24 hours after the event ends.
- The first successful code binds a device id that the phone generated. Another device is refused.
- The session token is random. Only its hash is stored. The phone keeps the token inside the encrypted vault, not in the URL.
- Revoking the link makes the next sync and the next pack download fail. The phone then wipes the pack.
- Secrets (link token hash, code hash, session hash, device hash) live in `gate_link_secrets`. They are not columns on `gate_links`, because organisers can already select `gate_links`.
- Adding staff does not yet ask the organiser to confirm it is them (D-87). UNCERTAIN. The check that exists is: this person owns the event.
- Co-hosts are not a working sign-in. Unlock is owner-only (D-138).

## Gate pack

D-156. The pack is built from `tickets`, `orders` (last 4 digits of the phone only), `events`, and `ticket_tiers`. It never selects `ticket_secrets`. `ticket_verify_material` is left as it is. It is too thin for a pack, and it is not widened.

Each ticket row in the pack has: public token, public key, revocation, holder name, tier name, whether it is voided, and a hash of the backup code. The wrapping key id is not included. That id only names the key that encrypts the private seed. It is not a verify key. A rotated ticket is a new public key on `tickets`. A code signed by the old key fails against the new one.

The backup hash is written when the ticket is issued, from the code that already exists in memory at that moment. It is SHA-256 of the token and the code. A stolen pack can still be guessed at (8 characters from 32 symbols). Five wrong tries lock the keypad. That is the control. The plaintext code and the private key stay off the scanner.

The phone encrypts the pack in IndexedDB with an AES-GCM key created on the device. `exportKey` must fail for that key. The key is not derived from the staff link. If storage fails, the phone does not scan.

The pack is refused 24 hours after `ends_at`, and the phone deletes it then. Refresh while online replaces the pack.

## What a scan checks

Offline, in this order (SPEC 7.4, zones skipped):

1. The code decodes and the signature matches the ticket public key in this pack (`decodeQrText`, then `openTicketCode`). A bad signature is "Edited ticket".
2. The token belongs to this event. Otherwise "Wrong event". Offline, the other event's title is not in the pack, so the reason stays "Wrong event". UNCERTAIN whether a later online sync should add the title.
3. Not voided, and the revocation matches. A void is "Voided ticket".
4. Rotating codes must be the current 30-second window or one either side. Fixed QR uses window `4294967295` and is single-use. An old rotating code is "Code too old".
5. Not already admitted on this phone, or on a scan that has already synced. Same phone again is amber ALREADY SCANNED with the first time.
6. Backup entry uses the hash. It is stored as a manual entry. It does not set the QR flag that Slice 4 will use for the 30% check (D-158). Name lookup is the same: manual, not a QR scan.
7. Five wrong backup codes lock code entry for 5 minutes on that phone, even with no signal. QR scanning never reads the lock. The organiser can unlock sooner. Lock and unlock are written to `audit_log`. The phone resets its lock only when it sees a higher unlock generation.

A database error does not admit anyone.

## Sync and the two-phone limit

SPEC 7.6. While online, the second phone is told immediately. While both are offline, both may show green. On sync:

- The earliest device time wins and is the admission.
- If the times are equal, the scan the server received first wins (`receive_seq`). A client scan id is not used to break the tie.
- The later scan is flagged and is not a second admission.
- Sending the same client scan id again returns the stored decision and does not add a row.
- Invalid and wrong-event scans are stored and do not compete for admission.
- One request holds at most 100 scans. A larger batch is rejected whole so a retry stays clean.
- Clock skew between two offline phones is UNCERTAIN. The rule uses the time each phone claims.

Only a winning QR admission sets `counts_as_qr`. Slice 4 counts those later. This slice does not compute the 30%.

## Organiser counts

The Gate page reads admitted scans for that event. It does not show the guest phone or email (D-118). The door screen shows the last 4 only after a backup code or a name match, so staff can check ID.

The page is the alert when a keypad locks. Email and WhatsApp for that alert wait until sending is approved. UNCERTAIN. Nothing is queued that the minute worker would mis-send.

## Analytics carried in from Slice 2

Object keys are scrubbed as well as values: ticket references, phones, emails, and token-like names. A function or other value that `structuredClone` cannot copy is replaced, and the scrubbed event is still sent. The raw event is never sent.

`/gate/` is treated like the ticket paths: no consent banner over the scanner, and the token is not indexed.

## Database

New migration only. Applied migrations are not edited.

- `tickets.backup_code_hash` and `tickets.voided_at`.
- `ticket_scans` gains a writer and columns for verdict, method, device time, client id, admission, QR flag, and conflict. No phone digits on this table, because organisers can select it.
- `gate_links` gains label, expiry, revoke, and unlock generation.
- `gate_link_secrets` is new, forced row level security, no policy for anon or authenticated, grants for `service_role`.
- Functions are `SECURITY INVOKER` with an empty `search_path`, except where a later review finds one that must bypass row level security. Public wrappers are revoked from anon and authenticated and granted to `service_role`.

## Acceptance (SPEC 4.3)

1. One link, one person, one event. It expires and can be revoked. Revoked links stop on the next sync and download nothing.
2. After the pack is on the phone, a valid ticket verifies with no network. The check itself is under a second. A physical mid-range phone was not in this environment. UNCERTAIN for that device.
3. Wrong event, an edited code, an expired window, and a void are red with a plain reason.
4. The same ticket on the same phone is amber ALREADY SCANNED with the first time.
5. Two offline phones are flagged on sync. Online, the second is told immediately.
6. Backup codes work offline and are manual entries. The keypad has no look-alike characters.
7. Five wrong codes lock entry for 5 minutes offline. QR is never locked. The organiser can unlock. Both are logged.
8. Uploading twice changes nothing.
9. The scanner is `#000000`. Verdict colours stay readable. Tap targets are at least 56px.
10. The organiser Gate page shows the checked-in count from synced scans.
11. A valid backup code shows the holder name and the last 4 digits of the phone.
12. The pack has no private key and no `ticket_secrets` columns. It is wiped 24 hours after the event.
13. A 60-character name with no spaces wraps on the find screen and the staff list.

## UNCERTAIN

- Offline wrong-event text does not name the other event.
- The backup hash is in the pack so the code works offline. D-156 says public keys and status. The hash is not a private key, and it is not the code. This is the chosen reading.
- The wrapping key id stays out of the pack. The task asked for key rotation via key id. The verify key is the public key on the ticket.
- Multi-day events admit once per ticket. Once-per-day is not on the ticket row (D-102, D-113).
- Confirm-it's-you before adding staff is not built (D-87).
- The 6-digit code and the lock alert are shown in the app. They are not sent on WhatsApp or email yet.
- Clock skew between offline phones.
- No physical iPhone. WebKit in Playwright is the stand-in. `@noble/ed25519` remains the verifier, as in Slice 2.
- `config.toml` says Postgres 15. This check used Postgres 16, which is what the previous builder ran locally. The CI image is still 15.
- A pack of thousands of keys was not timed on a mid-range phone.

## Deferred

- Slice 4 money, limits, refunds, and the 30% check itself (`docs/SPEC.md` 4.4, D-158). Scan rows record whether the winning admission was a QR.
- Zones and a wrong-zone verdict (D-48, s13d).
- Native scanner and pocket-router sync (SPEC 7.6, D-02).
- 15-second QR (D-123).
- Transfer and waitlist.

## Disagreements with the Slice 2 handover

The handover is context. The brief, SPEC, and DECISIONS win.

- The failed `db-drift` and `db-rls` jobs died while seeding, on `not_on_sale`, after migrations had applied. They did not fail because the drift script omits `ticket_secrets`. The sample order was inserted with the default status `held` and no event, and the sale trigger rejects that. The sales RLS fixture inserted a paid order on a draft event, which the same trigger rejects. Both are fixed without editing an applied migration. Seeding then stopped on `publish only through publish_event`, because the example events are inserted as published and the sales fixture publishes with a direct status update.
- The handover says to decrypt `ticket_secrets` on the server to show a backup code. SPEC 4.3 requires the backup code to work offline, and the same handover says never select `ticket_secrets` into a pack. The pack uses a hash written at issue time. Server decrypt stays on the buyer pass route only.
- The handover's key id lives only on `ticket_secrets`. It is not copied into the pack.
- Stay on OpenNext and the free Workers plan. The scanner is a SQL read and a POST. It does not need Redis, Queues, or Durable Objects.
