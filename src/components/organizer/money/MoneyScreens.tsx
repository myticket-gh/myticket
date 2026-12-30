import Link from "next/link";

import { formatCedis } from "@/lib/fees/quote";
import type { EventMoneyRow, PayoutSummary } from "@/lib/organizer/money";
import type { SalesMeter } from "@/lib/sales/limits";

import { DownloadPayouts } from "./DownloadPayouts";
import { GetPaidFields, GetPaidFixFields } from "./GetPaidFields";
import { LimitChips } from "./LimitChips";
import { MoneyFrame, MoneyGlyph } from "./MoneyFrame";

export const SAMPLE_ORGANISER = "Kasa Collective";
export const SAMPLE_EVENT = "Accra Sunset Sessions";
export const SAMPLE_NOTE = "Annual sunset show, 300 capacity. Vol. 1 and 2 ran with 96 and 180 guests.";

const SAMPLE_ORDERS = [
  { buyer: "Efua Owusu", tickets: "2 × General", paid: "MTN MoMo", price: 50_000 },
  { buyer: "Kojo Mensah", tickets: "1 × General", paid: "Card", price: 25_000 },
  { buyer: "Abena Asare", tickets: "1 × General", paid: "Telecel Cash", price: 25_000 },
] as const;

const SAMPLE_BARS = [
  { day: "21", height: 8 },
  { day: "22", height: 8 },
  { day: "23", height: 72 },
  { day: "24", height: 8 },
  { day: "25", height: 42 },
  { day: "26", height: 96 },
  { day: "27", height: 8 },
  { day: "28", height: 36 },
  { day: "29", height: 40 },
  { day: "30", height: 88 },
] as const;

function meterWidth(used: number, cap: number): number {
  if (cap <= 0) return 0;
  return Math.min(100, Math.round((used / cap) * 100));
}

function statusLabel(status: EventMoneyRow["status"]): string {
  switch (status) {
    case "held":
      return "Held";
    case "paid":
      return "Paid";
    case "in_review":
      return "In review";
    case "recovered":
      return "Recovered";
    default: {
      const never: never = status;
      return never;
    }
  }
}

function payoutAmount(row: EventMoneyRow): string {
  const value = row.displayPesewas ?? row.heldPesewas;
  if (row.status === "recovered") return `−${formatCedis(Math.abs(value))}`;
  return formatCedis(value);
}

function payoutDetail(row: EventMoneyRow, preview: boolean): string {
  if (preview && row.eventId === "sunset") return "Sat 19 Dec · 11 tickets · paid out Wed 23 Dec";
  if (preview && row.status === "paid") return "Paid · 72 hours after it ended, nothing open";
  if (preview && row.status === "in_review") return "In review · paid once we’ve checked it";
  if (preview && row.status === "recovered") return "Recovered · taken from a later payout after a refund";
  const when = new Date(row.startsAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  if (row.loadError) return `${when} · could not load held amount`;
  return `${when} · ${row.ticketsSold} ticket${row.ticketsSold === 1 ? "" : "s"}`;
}

export function GetPaidSetupScreen({
  organiserName,
  accountName,
  defaultNumber,
  ghanaCard,
  preview,
  notice,
}: {
  organiserName: string;
  accountName: string;
  defaultNumber: string;
  ghanaCard: string;
  preview: boolean;
  notice?: string | null;
}) {
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref="/organizer"
      barTitle="Step 1 of 1"
      barMuted
      pageTitle="Get paid"
      lead="Where should we send your ticket money?"
      pin
      action={
        <button className="mp-btn om-primary om-ink-btn" type="submit" form="get-paid-form">
          Submit for verification
        </button>
      }
    >
      {notice ? (
        <p className="om-help" role="status">
          {notice}
        </p>
      ) : null}
      <GetPaidFields accountName={accountName} defaultNumber={defaultNumber} ghanaCard={ghanaCard} preview={preview} />
    </MoneyFrame>
  );
}

export function GetPaidPendingScreen({
  organiserName,
  recipientLine,
}: {
  organiserName: string;
  recipientLine: string;
}) {
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref="/organizer"
      pageTitle="Get paid"
      titleAddon={
        <span className="om-pill om-pending">
          <MoneyGlyph name="clock" size={14} />
          Pending
        </span>
      }
      lead="Usually checked within 24 hours. You can keep creating free events."
      pin
      action={
        <Link className="mp-soft om-secondary" href="/organizer/events/new">
          Create a free event meanwhile
        </Link>
      }
    >
      <ol className="om-steps">
        <li>
          <span className="om-dot om-done" aria-hidden="true">
            <MoneyGlyph name="check" size={16} />
          </span>
          <div>
            <strong>Details received</strong>
            <span className="om-step-sub">{recipientLine}</span>
          </div>
        </li>
        <li>
          <span className="om-dot om-done" aria-hidden="true">
            <MoneyGlyph name="check" size={16} />
          </span>
          <div>
            <strong>Payout account saved</strong>
            <span>Paystack Transfer recipient</span>
          </div>
        </li>
        <li>
          <span className="om-dot om-wait">
            <MoneyGlyph name="clock" size={14} />
          </span>
          <div>
            <strong>Ghana Card check</strong>
            <span>In progress</span>
          </div>
        </li>
      </ol>
      <h2 className="om-sec">When it’s verified</h2>
      <section className="om-verified">
        <div className="om-verified-head">
          <h3>Paid tickets unlocked</h3>
          <span className="om-pill om-ok-pill">
            <MoneyGlyph name="shield" size={14} />
            Verified
          </span>
        </div>
        <p>
          Your limit to start: <strong>GH¢ 3,000.00</strong> in total sales until your first event ends cleanly (paid
          sales of GH¢ 500.00 or more, 20+ QR check-ins, not cancelled, no open refund or dispute 72 hours after it
          ends). Then up to <strong>GH¢ 10,000.00</strong> per event.
        </p>
        <div className="om-meter" aria-hidden="true">
          <span style={{ width: "0%" }} />
        </div>
        <p className="om-meter-label">GH¢ 0.00 of GH¢ 3,000.00 used</p>
      </section>
    </MoneyFrame>
  );
}

export function GetPaidFixScreen({
  organiserName,
  accountName,
  momoName,
  defaultNumber,
  preview,
}: {
  organiserName: string;
  accountName: string;
  momoName: string;
  defaultNumber: string;
  preview: boolean;
}) {
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref="/organizer"
      barTitle="Get paid"
      inlineTitle
      pin
      action={
        <button className="mp-btn om-primary om-ink-btn" type="submit" form="get-paid-fix-form">
          Send for checking
        </button>
      }
    >
      <p className="om-pill om-fix">
        <MoneyGlyph name="alert" size={14} />
        Needs a fix
      </p>
      <p className="om-lead-copy">We couldn’t verify your details. Fix this and we’ll check again, usually within 24 hours.</p>
      <section className="om-mismatch">
        <h2>Name doesn’t match</h2>
        <p>
          Ghana Card: <strong>{accountName}</strong>
        </p>
        <p>
          MoMo account: <strong>{momoName}</strong>
        </p>
        <p className="om-help">Ghana Card name must match the payout account.</p>
      </section>
      <GetPaidFixFields defaultNumber={defaultNumber} preview={preview} accountName={accountName} />
    </MoneyFrame>
  );
}

export function EventDashboardScreen({
  organiserName,
  title,
  when,
  salesPesewas,
  sold,
  capacity,
  today,
  todayPesewas,
  daysToGo,
  heldPesewas,
  paidOutPesewas,
  recipientLine,
  releaseBadge,
  meter,
  shareHref,
  gateHref,
  guestsHref,
  ordersHref,
  backHref,
  viewHref,
  preview,
  paused,
  error,
  reconcileMismatch,
  draft = false,
}: {
  organiserName: string;
  title: string;
  when: string;
  salesPesewas: number;
  sold: number;
  capacity: number;
  today: number;
  todayPesewas: number;
  daysToGo: number;
  heldPesewas: number;
  paidOutPesewas: number;
  recipientLine: string;
  releaseBadge: string;
  meter: SalesMeter | null;
  shareHref: string;
  gateHref: string;
  guestsHref: string;
  ordersHref: string;
  backHref: string;
  viewHref: string;
  preview: boolean;
  paused?: boolean;
  error?: boolean;
  reconcileMismatch?: boolean;
  /** Draft events show "Draft" instead of "On sale". */
  draft?: boolean;
}) {
  const soldWidth = capacity > 0 ? Math.min(100, Math.round((sold / capacity) * 100)) : 0;
  const used = meter?.usedPesewas ?? 0;
  const cap = meter?.capPesewas ?? 300_000;
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref={viewHref}
      backHref={backHref}
      wide
      barCenter={<span className={paused ? "om-pill om-paused" : "om-pill"}>{draft ? "Draft" : paused ? "Paused" : "On sale"}</span>}
      barRight={
        <Link className="mp-icon-btn" href={shareHref} aria-label="Share event">
          <MoneyGlyph name="share" />
        </Link>
      }
      pageTitle={title}
      lead={when}
    >
      {error ? (
        <p className="om-alert" role="alert">
          We could not load money for this event right now. Try again in a moment. Your sales are still recorded.
        </p>
      ) : null}
      {reconcileMismatch ? (
        <p className="om-help" role="status">
          Our books need a check for this event. Sales still show, but release waits until an admin clears the mismatch.
        </p>
      ) : null}
      <div className="om-phone-sales">
        <p className="om-kicker">Ticket sales</p>
        <p className="om-figure">{formatCedis(salesPesewas)}</p>
        <div className="om-meter om-meter-ink" aria-hidden="true">
          <span style={{ width: `${soldWidth}%` }} />
        </div>
        <p className="om-meter-row">
          <span>
            <strong>{sold}</strong> of {capacity} sold
          </span>
          <span>+{today} today</span>
        </p>
      </div>
      <div className="om-stats">
        <article>
          <p>Ticket sales</p>
          <strong>{formatCedis(salesPesewas)}</strong>
          <span>+{formatCedis(todayPesewas)} today</span>
        </article>
        <article>
          <p>Sold</p>
          <strong>
            {sold} / {capacity}
          </strong>
          <span>+{today} today · capacity only you see</span>
        </article>
        <article>
          <p>Held for you</p>
          <strong>{formatCedis(heldPesewas)}</strong>
          <span>{releaseBadge}</span>
        </article>
        <article>
          <p>Days to go</p>
          <strong>{daysToGo}</strong>
          <span>{when.split(" · ")[0]}</span>
        </article>
      </div>
      <div className="om-dash">
        <div className="om-dash-main">
          {preview ? (
            <section className="om-card om-desk-only">
              <div className="om-card-head">
                <h2>Tickets sold per day</h2>
                <span>Last 10 days · Nov</span>
              </div>
              <div className="om-chart" aria-hidden="true">
                {SAMPLE_BARS.map((bar) => (
                  <div key={bar.day} className="om-bar-col">
                    <span style={{ height: bar.height <= 8 ? "0%" : `${bar.height}%` }} />
                    <em>{bar.day}</em>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          {preview ? (
            <section className="om-card om-desk-only">
              <h2>Recent orders</h2>
              <table className="om-table">
                <thead>
                  <tr>
                    <th>Buyer</th>
                    <th>Tickets</th>
                    <th>Paid with</th>
                    <th>Ticket price</th>
                  </tr>
                </thead>
                <tbody>
                  {SAMPLE_ORDERS.map((order) => (
                    <tr key={order.buyer}>
                      <td>{order.buyer}</td>
                      <td>{order.tickets}</td>
                      <td>{order.paid}</td>
                      <td>{formatCedis(order.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Link className="om-more" href={ordersHref}>
                See all orders
              </Link>
            </section>
          ) : null}
        </div>
        <div className="om-dash-side">
          <section className="om-card money-held-card" aria-labelledby="held-card-title">
            <div className="money-held-head om-card-head">
              <h2 id="held-card-title">Held for you</h2>
              <span className="badge om-pill om-held" role="status">
                {releaseBadge}
              </span>
            </div>
            <p className="om-held-amount">{formatCedis(heldPesewas)}</p>
            <p className="om-help">To {recipientLine}</p>
            <p className="om-help">
              Paid out 72 hours after your event ends, if there’s no open refund or dispute.{" "}
              <Link href="/organizer/payouts">See all payouts</Link>
            </p>
            <div className="om-paid-row">
              <span>Paid out so far</span>
              <span>{formatCedis(paidOutPesewas)}</span>
              <span>—</span>
            </div>
          </section>
          {meter ? (
            <section className="om-limit">
              <h2>
                <MoneyGlyph name="alert" size={18} />
                {meter.graduated ? "Event sales limit" : "New organiser limit"}
              </h2>
              <p>
                {formatCedis(used)} of {formatCedis(cap)} used. Sales pause at the limit until your first event ends
                cleanly (GH¢ 500.00+ paid sales, 20+ QR check-ins, no open refund or dispute 72 hours after it ends).
              </p>
              <div className="om-meter om-meter-gold" aria-hidden="true">
                <span style={{ width: `${meterWidth(used, cap)}%` }} />
              </div>
              <Link href="/organizer/limits">How limits work</Link>
            </section>
          ) : (
            <p className="om-help" role="status">
              We couldn&apos;t load the sales limit.
            </p>
          )}
          <div className="om-quick">
            <p className="om-quick-title">Quick actions</p>
            <div className="mp-pair">
              <Link className="mp-soft" href={gateHref}>
                <MoneyGlyph name="scan" />
                Gate staff
              </Link>
              <Link className="mp-soft" href={guestsHref}>
                <MoneyGlyph name="users" />
                Guest list
              </Link>
            </div>
          </div>
        </div>
      </div>
    </MoneyFrame>
  );
}

export function SalesPausedScreen({
  organiserName,
  title,
  meter,
  waitlist,
  backHref,
  limitHref,
  supportHref,
}: {
  organiserName: string;
  title: string;
  meter: SalesMeter | null;
  waitlist: number | null;
  backHref: string;
  limitHref: string;
  supportHref: string;
}) {
  const cap = meter?.capPesewas ?? 300_000;
  const used = meter?.usedPesewas ?? cap;
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref={backHref}
      barTitle={title}
      inlineTitle
      pin
      action={
        <div className="om-pair-actions">
          <Link className="mp-soft" href={supportHref}>
            Contact support
          </Link>
          <Link className="mp-btn om-primary om-ink-btn" href={limitHref}>
            Request higher limit
          </Link>
        </div>
      }
    >
      <section className="om-limit">
        <h2>
          <MoneyGlyph name="pause" size={18} />
          Sales paused
        </h2>
        <p>
          You’ve reached your <strong>{formatCedis(cap)}</strong> limit for new organisers. Buyers now see “Sales paused”
          and can join the waitlist.
        </p>
        <div className="om-meter om-meter-gold" aria-hidden="true">
          <span style={{ width: "100%" }} />
        </div>
        <p className="om-meter-label">
          {formatCedis(used)} of {formatCedis(cap)} used
        </p>
      </section>
      <h2 className="om-sec">What happens next</h2>
      <ul className="om-list">
        <li>
          <MoneyGlyph name="calendar" />
          <span>
            Your limit rises to <strong>GH¢ 10,000.00</strong> per event once your first event ends cleanly: GH¢ 500.00+
            paid sales, 20+ QR check-ins, not cancelled, and no open refund or dispute 72 hours after it ends.
          </span>
        </li>
        <li>
          <MoneyGlyph name="users" />
          <span>
            {waitlist == null
              ? "People on the waitlist get first pick when sales reopen."
              : `${waitlist} people are on the waitlist. They get first pick when sales reopen.`}
          </span>
        </li>
        <li>
          <MoneyGlyph name="help" />
          <span>Need more for this event? Ask for a higher limit. We reply within 1 working day.</span>
        </li>
      </ul>
    </MoneyFrame>
  );
}

export function PayoutsScreen({
  organiserName,
  summary,
  rows,
  preview,
  canChange,
  error,
  signedIn,
}: {
  organiserName: string;
  summary: PayoutSummary | null;
  rows: EventMoneyRow[];
  preview: boolean;
  canChange: boolean;
  error?: boolean;
  signedIn: boolean;
}) {
  const csv = [
    "Payout,Details,Amount,Status",
    ...rows.map((row) => `${row.title},${payoutDetail(row, preview)},${payoutAmount(row)},${statusLabel(row.status)}`),
  ].join("\n");
  const liveRows = preview ? rows.filter((row) => row.eventId === "sunset" || row.title === SAMPLE_EVENT) : rows;
  const exampleRows = preview ? rows.filter((row) => ["past-paid", "in-review", "recovered"].includes(row.eventId)) : [];
  const month = preview ? "DECEMBER 2026" : rows[0] ? new Date(rows[0].startsAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" }).toUpperCase() : "";

  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref="/organizer"
      barTitle="Payouts"
      inlineTitle
      barRight={<DownloadPayouts csv={csv} />}
      wide
    >
      {!signedIn ? (
        <p>
          <Link href="/auth/sign-in?returnTo=/organizer/payouts">Sign in</Link> to see payout history.
        </p>
      ) : error || !summary ? (
        <p className="om-alert" role="alert">
          We could not load your payout totals right now. Try again in a moment. Your sales are still recorded.
        </p>
      ) : (
        <>
          <div className="om-totals" role="group" aria-label="Payout totals">
            <article>
              <p>Held for you</p>
              <strong>{formatCedis(summary.heldPesewas)}</strong>
            </article>
            <article>
              <p>Paid out</p>
              <strong>{formatCedis(summary.paidOutPesewas)}</strong>
            </article>
            <article>
              <p>In review</p>
              <strong>{formatCedis(summary.inReviewPesewas)}</strong>
            </article>
          </div>
          <div className="om-recipient">
            <p>To {summary.recipient?.label ?? "Add a payout account on Get paid before your first release."}</p>
            {canChange ? (
              <Link href="/organizer/payouts/change">Change</Link>
            ) : (
              <Link href="/organizer/get-paid">Change</Link>
            )}
          </div>
          {month ? <p className="om-month">{month}</p> : null}
          <PayoutRows rows={preview ? liveRows : rows} preview={preview} />
          {exampleRows.length > 0 ? (
            <>
              <p className="om-month">EXAMPLE STATES</p>
              <PayoutRows rows={exampleRows} preview />
            </>
          ) : null}
          <p className="om-help">
            Amounts are your ticket prices. We pay out 72 hours after each event ends. Booking and payment fees are not
            part of your payout.
          </p>
        </>
      )}
    </MoneyFrame>
  );
}

function PayoutRows({ rows, preview }: { rows: EventMoneyRow[]; preview: boolean }) {
  if (rows.length === 0) {
    return <p role="status">No ticket sales yet. Held amounts show here after your first paid order.</p>;
  }
  return (
    <>
      <div className="om-pay-head" aria-hidden="true">
        <span>Payout</span>
        <span>Details</span>
        <span>Amount</span>
      </div>
      <ul className="om-pay-list">
        {rows.map((row) => (
          <li key={row.eventId}>
            <strong>{row.title}</strong>
            <span className="om-pay-detail">{payoutDetail(row, preview)}</span>
            <div className="om-pay-side">
              <strong>{row.loadError ? "—" : payoutAmount(row)}</strong>
              <span className={`om-pill om-${row.status}`}>{statusLabel(row.status)}</span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function LimitsScreen({
  organiserName,
  requestHref,
}: {
  organiserName: string;
  requestHref: string;
}) {
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref="/organizer"
      barTitle="How limits work"
      inlineTitle
      lead="Limits protect buyers while we get to know new organisers."
      pin
      action={
        <Link className="mp-btn om-primary" href={requestHref}>
          Request higher limit
        </Link>
      }
    >
      <div className="om-card om-limit-amounts">
        <p>
          <span>New organisers</span>
          <strong>GH¢ 3,000.00 total</strong>
        </p>
        <p>
          <span>After your first clean event</span>
          <strong>GH¢ 10,000.00 per event</strong>
        </p>
      </div>
      <h2 className="om-sec">What is a clean event?</h2>
      <ul className="om-list">
        <li>
          <MoneyGlyph name="check" />
          <span>It has ended and wasn’t cancelled.</span>
        </li>
        <li>
          <MoneyGlyph name="clock" />
          <span>72 hours after it ends, there’s no open refund or dispute.</span>
        </li>
        <li>
          <MoneyGlyph name="scan" />
          <span>It sold at least GH¢ 500.00 in paid tickets, and 20 or more tickets were scanned in by QR. Free events don’t count.</span>
        </li>
      </ul>
      <h2 className="om-sec">At the limit</h2>
      <ul className="om-list">
        <li>
          <MoneyGlyph name="pause" />
          <span>Sales pause. Buyers see “Sales paused” and can join the waitlist.</span>
        </li>
        <li>
          <MoneyGlyph name="ticket" />
          <span>Tickets already sold keep working.</span>
        </li>
        <li>
          <MoneyGlyph name="trend" />
          <span>Need more? Ask for a higher limit and we reply within 1 working day.</span>
        </li>
      </ul>
    </MoneyFrame>
  );
}

export function LimitRequestScreen({
  organiserName,
  eventId,
  meter,
  note,
  preview,
  verified,
  error,
  backHref,
}: {
  organiserName: string;
  eventId: string;
  meter: SalesMeter | null;
  note: string;
  preview: boolean;
  verified: boolean;
  error?: string;
  backHref: string;
}) {
  const cap = meter?.capPesewas ?? 300_000;
  const offer5 = cap < 500_000;
  const offer10 = cap < 1_000_000;
  const defaultChoice = offer10 ? "1000000" : offer5 ? "500000" : "other";
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref={backHref}
      barTitle="Request a higher limit"
      inlineTitle
      pin
      action={
        preview ? (
          <button className="mp-btn om-primary om-ink-btn" type="button">
            Send request
          </button>
        ) : (
          <button className="mp-btn om-primary om-ink-btn" type="submit" form="limit-request-form">
            Send request
          </button>
        )
      }
    >
      {meter ? (
        <p className="om-current">
          Current limit <strong>{formatCedis(meter.capPesewas)}</strong> · used {formatCedis(meter.usedPesewas)}
        </p>
      ) : null}
      {error === "amount" ? <p className="om-help" role="status">Enter an amount above zero.</p> : null}
      {error === "pending" ? <p className="om-help" role="status">You already have a request waiting. We reply by email.</p> : null}
      {error === "not_a_raise" ? <p className="om-help" role="status">That amount is not above the current limit.</p> : null}
      {error === "failed" ? <p className="om-help" role="status">We couldn’t send that request. Try again.</p> : null}
      <form
        id="limit-request-form"
        className="om-form"
        action={preview ? undefined : "/api/organizer/limit-request"}
        method={preview ? undefined : "post"}
      >
        {preview ? null : <input type="hidden" name="event_id" value={eventId} />}
        <LimitChips offer5={offer5} offer10={offer10} defaultChoice={defaultChoice} />
        <label className="om-label" htmlFor="limit-note">
          Tell us about the event
        </label>
        <textarea className="mp-area" id="limit-note" name="note" maxLength={500} rows={4} defaultValue={note} readOnly={preview} />
        <p className="om-label">Proof (optional)</p>
        <label className="om-proof">
          <MoneyGlyph name="image" />
          <span>Venue booking or past event photos</span>
          <input className="mp-sr" type="file" accept="image/*,.pdf" disabled={preview} />
        </label>
        {verified ? (
          <p className="om-verified-note">
            <MoneyGlyph name="shield" size={16} />
            Ghana Card verified · MoMo name matches
          </p>
        ) : null}
      </form>
    </MoneyFrame>
  );
}

export function LimitSentScreen({
  organiserName,
  title,
  waitlist,
  paused,
  backHref,
  dashHref,
}: {
  organiserName: string;
  title: string;
  waitlist: number | null;
  paused: boolean;
  backHref: string;
  dashHref: string;
}) {
  const wait =
    waitlist == null
      ? "waitlist guests keep their place."
      : `your ${waitlist} waitlist guests keep their place.`;
  return (
    <MoneyFrame
      organiserName={organiserName}
      viewHref="/organizer"
      backHref={backHref}
      barTitle={title}
      inlineTitle
      center
    >
      <div className="om-sent">
        <div className="om-clock" aria-hidden="true">
          <MoneyGlyph name="clock" size={28} />
        </div>
        <h2>Request sent</h2>
        <p>
          We’ll reply by email and WhatsApp within 1 working day.
          {paused ? ` Sales stay paused until then, and ${wait}` : null}
        </p>
        <Link className="mp-btn om-primary om-sent-back" href={dashHref}>
          Back to dashboard
        </Link>
      </div>
    </MoneyFrame>
  );
}

export function previewPayoutRows(): EventMoneyRow[] {
  return [
    {
      eventId: "sunset",
      title: SAMPLE_EVENT,
      startsAt: "2026-12-19T16:00:00.000Z",
      ticketsSold: 11,
      heldPesewas: 275_000,
      status: "held",
      reconcileMismatch: false,
    },
    {
      eventId: "past-paid",
      title: "Past event",
      startsAt: "2026-11-01T16:00:00.000Z",
      ticketsSold: 8,
      heldPesewas: 120_000,
      displayPesewas: 120_000,
      status: "paid",
      reconcileMismatch: false,
    },
    {
      eventId: "in-review",
      title: "Report or dispute open",
      startsAt: "2026-11-08T16:00:00.000Z",
      ticketsSold: 4,
      heldPesewas: 0,
      displayPesewas: 0,
      status: "in_review",
      reconcileMismatch: false,
    },
    {
      eventId: "recovered",
      title: "Refund recovered",
      startsAt: "2026-10-20T16:00:00.000Z",
      ticketsSold: 1,
      heldPesewas: -25_000,
      displayPesewas: 25_000,
      status: "recovered",
      reconcileMismatch: false,
    },
  ];
}
