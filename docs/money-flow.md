# Money flow

This is the live order of payment, refund, payout, scan, and transfer. The names are the ones in the database functions. A step that the code does not enforce is marked GAP.

The payout decision order is `public.release_event_payout` in `supabase/migrations/20251204160000_payout_release_switch_blocks_send.sql`. The same order is tested in `src/lib/payments/payout-gates.ts`. The database tests in `tests/unit/payout-release-db.test.ts` already cover `not_ended`, `too_soon`, `open_refund`, and a second release.

```mermaid
stateDiagram-v2
  [*] --> Held: checkout creates the order
  Held --> Pending: buyer starts Paystack
  Pending --> Paid: charge.success verified, mark_order_paid
  Pending --> RefundDue: late, duplicate, or amount mismatch
  Paid --> RefundDue: organiser refund or cancel
  RefundDue --> RefundSent: Paystack refund succeeds
  RefundSent --> TicketsVoid: order status refunded voids tickets
  Paid --> ScanAdmitted: one admitted scan
  ScanAdmitted --> ScanConflict: a later valid scan is not a second entry
  Paid --> PayoutReview: event ended plus 72 hours
  PayoutReview --> PayoutReleased: gates pass, one journal
  PayoutReleased --> TransferScheduled
  TransferScheduled --> TransferSending
  TransferSending --> TransferSent: Paystack success
  TransferSending --> TransferFailed
  PayoutReleased --> [*]: already released is a no-op
  TicketsVoid --> [*]: scan and transfer refused
```

## What the code does

| Step | Enforced by | Result |
|---|---|---|
| Charge webhook twice | `handlePaystackWebhook` returns when `remember` says `replay` | `markPaid` is not called again |
| Payout before the event ends | `release_event_payout` reason `not_ended`, then `too_soon` for 72 hours | review, no transfer |
| Payout while a refund is open | reason `open_refund` when refund status is not `sent`, `succeeded`, or `cancelled` | review, no transfer |
| Payout twice | a `payout_released` ledger journal returns `already` | no second transfer |
| Second admitted scan | unique index `ticket_scans_one_admission`, and `judgeQr` | the second scan is not an entry |
| Refund then scan | trigger `orders_void_tickets_on_refund` sets `voided_at` and bumps revocation | `judgeQr` says voided |
| Transfer after use or refund | trigger `ticket_transfers_refuse_used` | insert raises |

`PAYOUT_RELEASE_ENABLED` and `payout_release_controls.release_enabled` both stay off until legal review. A paused control or a freeze returns `hold` and sends nothing.

## Late refund and post-payout clearing

Two different late paths exist. Both keep the ledger balanced. Neither path is a second payout.

### Late payment before payout (`late_refund` / `refund_late`)

`mark_order_paid` returns `late_refund` when the charge arrives after the hold expired and the seats are gone, or when the event is already cancelled. The order becomes `refunded` with `outcome = 'late_refund'`. A refund row with reason `late` is recorded, and Paystack is asked to refund.

Cancelled-event in-flight refunds record `includes_fees = true` for the full buyer total and book `refund_recorded`. Seats-gone late refunds record `includes_fees = false` and book `refund_late`.

`private.ledger_post_refund_by_id` then books journal kind `refund_late` with idempotency key `refund:<refund_id>`:

| Account | Debit | Credit |
|---|---|---|
| `buyer_payment_clearing` | full verified payment (`payment.amount_pesewas`) | |
| `refunds_payable` | | ticket-face refund amount (`includes_fees = false`) |
| `refund_reserve` | | 1% of ticket pesewas, capped by the booking fee, omitted when zero |
| `platform_fee_revenue` | | remaining booking fee, omitted when zero |
| `paystack_fee_liability` | | payment fee, omitted when zero |

A replay of the same late refund hits the unique journal key and does not book a second `refund_late` journal. A late refund with `includes_fees = true` uses `refund_recorded` instead, same as duplicate, coupon-exhausted, and amount-mismatch refunds: debit `buyer_payment_clearing`, credit `refunds_payable`, for the refund amount only.

### Refund after payout (`post_release` / `organizer_debt_opened`)

Once a `payout_released` journal exists for the event, a later buyer refund cannot take money back out of `organizer_held`. `record_post_release_refund` (and `record_post_release_refund_for_payment`) then:

1. Caps the request at the order ticket pesewas.
2. Opens organiser debt for the full request: journal kind `organizer_debt_opened`, key `debt-refund-<order_id>`, debit `organizer_debt_receivable`, credit `refunds_payable`.
3. Inserts `organizer_debts` for that organiser if none exists.
4. Splits the Paystack send into a `recorded` refund for the covered amount and a `needs_attention` refund for the waiting remainder. Cover is limited by remaining room under the GH¢ 2,000 safety stop and, when the live Paystack balance is known, by that balance. A null balance is unknown, not zero.
5. Leaves `includes_fees = false`. Fees are not clawed back on this path.

The covered refund is sent to Paystack. The waiting remainder stays `needs_attention` until the pooled balance can cover it. If recording the post-release stop fails, `note_post_release_stop_blocked` marks the refund `needs_attention` and queues `post_release_stop_blocked`. Nothing is sent.

### Reconciliation after a post-payout refund

The next `release_event_payout` for that organiser reads `private.organizer_debt_pesewas`. It withholds `least(debt, held)` from the held balance:

| Account | Debit | Credit |
|---|---|---|
| `organizer_held` | full held amount | |
| `organizer_debt_receivable` | | amount withheld for debt |
| `payouts_paid` | | net transfer after the withhold |

`release_event_payout` omits the `payouts_paid` credit when debt consumes the full held balance (`v_net = 0`). When the receivable balance is no longer positive, the `organizer_debts` row is deleted. Daily books still require every journal to balance, and the Paystack pooled balance must cover held organiser money plus pending refunds.

## GAP

- A missing event id returns reason `not_ended` from `release_event_payout`. That is the function's own result, not a separate "missing" state.
- Payout is per event, not per ticket. A succeeded refund reduces the held balance. There is no row that says one ticket id cannot sit on both a refund item and a payout. Refunded orders are not `status = paid`, so their tickets are not in the payout scan count.
- `partly_refunded` does not void every ticket. Refund items do not name a ticket.
- A phone that already downloaded the pack can scan offline until the next pack refresh sees `voided_at`.
- `ticket_transfers` had no writer. The new trigger is the gate. Nothing in the app inserts a transfer yet.
- Paystack transfer states in `apply_transfer_result` are `sent`, `failed`, `reversed`, `pending`, `blocked`, and `needs_attention`. A pending verify leaves the row in `sending` and does not send a second transfer.
