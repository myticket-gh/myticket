import Link from "next/link";

import { payoutReleaseCopy } from "@/components/organizer/payout-release-copy";

export function PayoutSentScreen() {
  const copy = payoutReleaseCopy();
  return (
    <main className="screen organiser">
      <h1>Payout sent</h1>
      <p className="meta">My Ticket · hello@myticket.gh</p>
      <p>
        <strong>{copy.sent.subject}</strong>
      </p>
      <h2>Your payout is on its way</h2>
      <p>Accra Sunset Sessions ended 72 hours ago with nothing open, so we have sent your ticket money.</p>
      <dl className="money-facts">
        <div>
          <dt>Paid to you</dt>
          <dd className="price">{copy.sent.amount}</dd>
        </div>
        <div>
          <dt>To</dt>
          <dd>MTN MoMo •• 0142 · KWESI ASANTE</dd>
        </div>
        <div>
          <dt>Reference</dt>
          <dd>
            <span className="mono">{copy.sent.reference}</span>
          </dd>
        </div>
      </dl>
      <p>My Ticket paid the Transfer fee. Booking and payment fees are not part of your payout.</p>
      <p>
        <Link className="btn btn-primary" href="/organizer/payouts">
          See payout details
        </Link>
      </p>
    </main>
  );
}
