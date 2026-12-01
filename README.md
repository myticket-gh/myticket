# My Ticket

My Ticket is an event ticketing website for Ghana (a PWA that works like an app in the phone's browser). Anyone can sell tickets to an event, and anyone can buy one in under a minute with Mobile Money (MTN, Telecel, AT) or a card.

- Under 500 guests: no My Ticket fee. 500 or more guests: 5% all-in, shown as one price.
- Tickets are signed QR codes that change every 30 seconds and scan offline at the gate.
- New organizers' money is held until 24 hours after the event; verified organizers are paid next day.

**Status:** Slice 1 web checkout (Part A) is on branch `build/002-event-checkout` (see `specs/002-event-checkout.md`). Paystack stays in test mode. WhatsApp, live QR, and payouts are not in this slice.

## Read this first
- [`docs/SPEC.md`](docs/SPEC.md): the master spec. Starts with a one-page summary.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): numbered log of every locked decision.

## Rules for this repository
- Nothing goes to production without the owner's explicit approval.
- Agents only touch the Supabase staging project.
- No secrets in the repo, in chat, or in logs. Only the names of secrets are written down.
- Sample data is always labelled "Example".
