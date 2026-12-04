import Link from "next/link";

import { payoutReleaseCopy } from "@/components/organizer/payout-release-copy";

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <p>
      <Link href={href}>{label}</Link>
    </p>
  );
}

export function PayoutFailedScreen() {
  const copy = payoutReleaseCopy();
  return (
    <main className="screen organiser">
      <BackLink href="/organizer/payouts" label="Payouts" />
      <h1>Payouts</h1>
      <div className="note note-danger" role="alert">
        <p>
          <strong>{copy.failed.heading}</strong>
        </p>
        <p>{copy.failed.body}</p>
      </div>
      <dl className="money-facts">
        <div>
          <dt>Event</dt>
          <dd>Accra Sunset Sessions</dd>
        </div>
        <div>
          <dt>Amount</dt>
          <dd className="price">{copy.sent.amount}</dd>
        </div>
        <div>
          <dt>Reason from Paystack</dt>
          <dd>{copy.failed.reason}</dd>
        </div>
        <div>
          <dt>Reference</dt>
          <dd>
            <span className="mono">{copy.failed.reference}</span>
          </dd>
        </div>
      </dl>
      <p>We try once more after a check. If it fails again, My Ticket contacts you.</p>
      <p>Check the number and name, or change your payout account. A new account waits 24 hours before we pay into it.</p>
      <p>
        <Link className="btn btn-primary" href="/organizer/get-paid">
          Change payout account
        </Link>
      </p>
      <p>
        <Link className="btn btn-quiet" href="/help">
          Contact support
        </Link>
      </p>
    </main>
  );
}

export function MoneyOwedScreen() {
  const copy = payoutReleaseCopy();
  return (
    <main className="screen organiser">
      <BackLink href="/organizer" label="Organiser" />
      <h1>Money owed</h1>
      <p className="meta">Kasa Collective · since Tue 22 Dec</p>
      <p className="price">{copy.debt.owed}</p>
      <p>
        Kasa Collective Live was paid out, then buyers were refunded after reports. GH¢ 9,000 came out of money we were
        releasing to you. The rest is owed.
      </p>
      <h2>How it gets paid back</h2>
      <p>From money we release to you after your next event ends cleanly. Never from ticket money held for an event that has not happened yet.</p>
      <p>Or pay it back now by MoMo or a payment link.</p>
      <div className="note note-warn" role="alert">
        <p>
          <strong>While you owe</strong>
        </p>
        <p>{copy.debt.whileYouOwe}</p>
      </div>
      <p>
        <Link className="btn btn-primary" href="/preview/pay-back">
          Pay it back
        </Link>
      </p>
      <p>
        <Link className="btn btn-quiet" href="/preview/refund-progress">
          See refunds
        </Link>
      </p>
    </main>
  );
}

export function SalesPausedDebtScreen() {
  const copy = payoutReleaseCopy();
  return (
    <main className="screen organiser">
      <p>
        <Link href="/organizer">Back</Link>
      </p>
      <p className="badge">Sales paused</p>
      <h1>Rooftop New Year</h1>
      <p className="meta">Thu 31 Dec · 9 days to go</p>
      <div className="note note-warn" role="alert">
        <p>
          <strong>Sales paused on all your events</strong>
        </p>
        <p>
          You owe {copy.debt.owed} from refunds after Kasa Collective Live. Buyers see &quot;Sales paused&quot; and can join
          the waitlist. Tickets already sold keep working.
        </p>
      </div>
      <p>
        <Link className="btn btn-secondary" href="/preview/pay-back">
          Pay it back
        </Link>
      </p>
      <p className="meta">Sold 24 / 200 · Held for this event GH¢ 9,600</p>
      <p>Money held for Rooftop New Year stays for its buyers. It is not used for what you owe.</p>
      <p>Blocked until it is paid back: new events, payout-account changes, limit raises.</p>
    </main>
  );
}

export function PayBackScreen() {
  const copy = payoutReleaseCopy();
  return (
    <main className="screen organiser">
      <BackLink href="/preview/money-owed" label="Money owed" />
      <h1>Pay it back</h1>
      <p className="meta">Kasa Collective owes</p>
      <p className="price">{copy.debt.owed}</p>
      <fieldset>
        <legend className="meta">How to pay</legend>
        <label className="field">
          <input type="radio" name="payback" value="momo" defaultChecked /> MoMo prompt · MTN MoMo 024 ••• 0142
        </label>
        <label className="field">
          <input type="radio" name="payback" value="link" /> Payment link · a myticket.gh link we email you
        </label>
      </fieldset>
      <dl className="money-facts">
        <div>
          <dt>Owed</dt>
          <dd>{copy.debt.owed}</dd>
        </div>
        <div>
          <dt>Payment fee</dt>
          <dd>{copy.debt.payBackFee}</dd>
        </div>
      </dl>
      <p>Sales reopen within minutes once Paystack confirms the payment.</p>
      <p>Only pay here or through a myticket.gh link. We never ask you to pay a personal number.</p>
      <p>
        <Link className="btn btn-primary" href="/preview/pay-back">
          Pay {copy.debt.owed} with MoMo
        </Link>
      </p>
    </main>
  );
}

export function RefundProgressScreen() {
  const copy = payoutReleaseCopy();
  return (
    <main className="screen organiser">
      <BackLink href="/organizer" label="Organiser" />
      <h1>Refunds</h1>
      <p className="meta">Kasa Collective Live · refunds after reports</p>
      <p className="meta">Refunded 36 · In progress 24 · GH¢ 9,000 of GH¢ 15,000 back to buyers</p>
      <div className="note note-warn" role="status">
        <p>
          <strong>{copy.refund.heading}</strong>
        </p>
        <p>{copy.refund.body}</p>
        <p>
          You owe the GH¢ 6,000. We take it only from money we release to you after an event ends cleanly, never from
          ticket money held for an event that has not happened yet.
        </p>
      </div>
      <ul className="money-history">
        <li className="money-history-row">
          <div>
            <p>Efua Owusu</p>
            <p className="meta">1 × GA · to MoMo •• 3381</p>
          </div>
          <p>
            <span className="price">GH¢ 250</span> <span className="badge">Refunded</span>
          </p>
        </li>
        <li className="money-history-row">
          <div>
            <p>Kojo Mensah</p>
            <p className="meta">2 × GA · to MoMo •• 7720</p>
          </div>
          <p>
            <span className="price">GH¢ 500</span> <span className="badge">In progress</span>
          </p>
        </li>
      </ul>
      <p className="meta">Ticket price only. Fees are non-refundable. We email you when every refund is done.</p>
    </main>
  );
}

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
