import Link from "next/link";

import { formatCedis } from "@/lib/fees/quote";
import type { EventMoneyRow, PayoutSummary } from "@/lib/organizer/money";
import { formatHeldRelease, heldHeadline } from "@/lib/organizer/money";

export function MoneyLoadError({ screen }: { screen: "payouts" | "event" }) {
  const label =
    screen === "payouts"
      ? "We could not load your payout totals right now."
      : "We could not load money for this event right now.";
  return (
    <p className="note note-warn" role="alert">
      {label} Try again in a moment. Your sales are still recorded.
    </p>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="money-stat" aria-label={`${label}: ${value}`}>
      <p className="money-stat-label">{label}</p>
      <p className="money-stat-value price">{value}</p>
    </div>
  );
}

export function PayoutSummaryStrip({ summary }: { summary: PayoutSummary }) {
  return (
    <div className="money-summary" role="group" aria-label="Payout totals">
      <StatCard label="Held for you" value={heldHeadline(summary.heldPesewas)} />
      <StatCard label="Paid out" value={heldHeadline(summary.paidOutPesewas)} />
      <StatCard label="In review" value={heldHeadline(summary.inReviewPesewas)} />
    </div>
  );
}

export function PayoutRecipientLine({ summary }: { summary: PayoutSummary }) {
  return (
    <div className="money-recipient">
      <p className="meta" id="payout-recipient-desc">
        {summary.recipient?.label ?? "Add a payout account on Get paid before your first release."}
      </p>
      <Link className="money-link" href="/organizer/get-paid" aria-describedby="payout-recipient-desc">
        Change
      </Link>
    </div>
  );
}

export function PayoutHistoryList({ rows }: { rows: EventMoneyRow[] }) {
  if (rows.length === 0) {
    return <p role="status">No ticket sales yet. Held amounts show here after your first paid order.</p>;
  }
  return (
    <ul className="money-history">
      {rows.map((row) => (
        <li key={row.eventId} className="money-history-row">
          <div className="money-history-main">
            <p className="money-history-title">{row.title}</p>
            <p className="meta">
              {new Date(row.startsAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
              {row.loadError ? (
                <span role="alert"> · could not load held amount</span>
              ) : (
                <>
                  {" · "}
                  {row.ticketsSold} ticket{row.ticketsSold === 1 ? "" : "s"}
                  {row.reconcileMismatch ? " · needs review" : ""}
                </>
              )}
            </p>
          </div>
          <div className="money-history-side">
            <p className="price">{row.loadError ? "—" : formatCedis(row.displayPesewas ?? row.heldPesewas)}</p>
            <span className="badge">
              {row.status === "held"
                ? "Held"
                : row.status === "paid"
                  ? "Paid"
                  : row.status === "recovered"
                    ? "Recovered"
                    : "In review"}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function EventHeldCard({
  title,
  endsAt,
  heldPesewas,
  ticketsSold,
  capacity,
  releaseLabel,
}: {
  title: string;
  endsAt: string;
  heldPesewas: number;
  ticketsSold: number;
  capacity: number;
  releaseLabel: string;
}) {
  const pct = capacity > 0 ? Math.min(100, (ticketsSold / capacity) * 100) : 0;
  return (
    <section className="money-held-card" aria-labelledby="held-card-title">
      <div className="money-held-head">
        <h2 id="held-card-title" className="money-held-heading">
          Held for you
        </h2>
        <span className="badge" role="status">
          {releaseLabel}
        </span>
      </div>
      <p className="money-held-amount price" aria-live="polite">
        {formatCedis(heldPesewas)}
      </p>
      <p className="meta">
        Ticket sales for <strong>{title}</strong>
      </p>
      <div className="money-progress" aria-hidden="true">
        <span className="money-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="meta">
        <strong>{ticketsSold}</strong>
        {capacity > 0 ? ` of ${capacity} sold` : " sold"}
      </p>
      <p className="meta">
        Paid out 72 hours after your event ends, if there is no open refund or dispute.{" "}
        <Link href="/organizer/payouts">See all payouts</Link>
      </p>
      <p className="sr-only">Release timing is based on event end: {formatHeldRelease(endsAt)}.</p>
    </section>
  );
}