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

## GAP

- A missing event id returns reason `not_ended` from `release_event_payout`. That is the function's own result, not a separate "missing" state.
- Payout is per event, not per ticket. A succeeded refund reduces the held balance. There is no row that says one ticket id cannot sit on both a refund item and a payout. Refunded orders are not `status = paid`, so their tickets are not in the payout scan count.
- `partly_refunded` does not void every ticket. Refund items do not name a ticket.
- A phone that already downloaded the pack can scan offline until the next pack refresh sees `voided_at`.
- `ticket_transfers` had no writer. The new trigger is the gate. Nothing in the app inserts a transfer yet.
- Paystack transfer states in `apply_transfer_result` are `sent`, `failed`, `reversed`, `pending`, `blocked`, and `needs_attention`. A pending verify leaves the row in `sending` and does not send a second transfer.
