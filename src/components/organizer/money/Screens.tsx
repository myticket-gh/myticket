import type { ReactNode } from "react";
import Link from "next/link";

import { BackButton, OrganiserShell } from "@/components/organizer/frames/Shell";
import { formatCedis } from "@/lib/fees/quote";
import { PayoutChangeScreen, SAMPLE_ORGANISER } from "@/components/organizer/manage/Screens";
import "@/styles/organiser-money.css";

import { ConfirmDialog } from "./ConfirmDialog";
import { Glyph } from "./icons";
import { GatedPayButton, PayBackChoices } from "./PayBackChoices";

type RefundStatus = "Refunded" | "In progress" | "Needs buyer";

export type RefundRow = {
  id?: string;
  name: string;
  detail: string;
  amount: string;
  status: RefundStatus;
};

function MoneyPage({
  organiserName,
  viewHref,
  children,
}: {
  organiserName: string;
  viewHref: string;
  children: ReactNode;
}) {
  return (
    <OrganiserShell organiserName={organiserName} viewHref={viewHref}>
      <div className="mn-page">
        {children}
        <footer className="mn-foot">
          <span>© 2026 My Ticket</span>
          <nav aria-label="Footer">
            <a href="/help">Help centre</a>
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/contact">Contact us</a>
          </nav>
        </footer>
      </div>
    </OrganiserShell>
  );
}

function TitleBar({ title, backHref }: { title: string; backHref: string }) {
  return (
    <div className="mn-bar">
      <BackButton href={backHref} />
      <h1>{title}</h1>
      <span />
    </div>
  );
}

function HelpLine() {
  return (
    <p className="mn-help">
      <Glyph name="help" size={16} />
      <span>
        Need help? <a href="/help">Help centre</a>
      </span>
    </p>
  );
}

function StatusPill({ status }: { status: RefundStatus }) {
  const tone = status === "Refunded" ? "ok" : status === "In progress" ? "wait" : "need";
  return <span className={`mn-pill mn-pill-${tone}`}>{status}</span>;
}

function RefundList({ rows }: { rows: RefundRow[] }) {
  return (
    <>
      <ul className="mn-refunds mn-phone-only">
        {rows.map((row) => (
          <li key={row.id ?? row.name}>
            <div>
              <p className="mn-name">{row.name}</p>
              <p className="mn-sub">{row.detail}</p>
            </div>
            <div className="mn-refund-side">
              <p className="mn-amount">{row.amount}</p>
              <StatusPill status={row.status} />
            </div>
          </li>
        ))}
      </ul>
      <table className="mn-table mn-desktop-only">
        <thead>
          <tr>
            <th>Buyer</th>
            <th>Refund to</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id ?? row.name}>
              <td>{row.name}</td>
              <td>{row.detail}</td>
              <td>
                <div className="mn-refund-side">
                  <span className="mn-amount">{row.amount}</span>
                  <StatusPill status={row.status} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const RP1_ROWS: RefundRow[] = [
  { name: "Efua Owusu", detail: "2 × GA · to MoMo •• 3381", amount: "GH¢ 500.00", status: "Refunded" },
  { name: "Selorm A.", detail: "1 × VIP · to card •• 4410", amount: "GH¢ 250.00", status: "In progress" },
  { name: "Yaw Boateng", detail: "1 × GA · MoMo number closed", amount: "GH¢ 250.00", status: "Needs buyer" },
];

const RP1W_ROWS: RefundRow[] = [
  { name: "Efua Owusu", detail: "1 × GA · to MoMo •• 3381", amount: "GH¢ 250.00", status: "Refunded" },
  { name: "Kojo Mensah", detail: "2 × GA · to MoMo •• 7720", amount: "GH¢ 500.00", status: "In progress" },
];

export type LiveRefunds = {
  refunded: number;
  inProgress: number;
  needsBuyer: number;
  refundedPesewas: number;
  totalPesewas: number;
  rows: RefundRow[];
  failed?: boolean;
};

function refundPercent(done: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((done / total) * 1000) / 10}%`;
}

function RefundsEmpty({ failed }: { failed?: boolean }) {
  return (
    <p className="mn-note" role="status">
      {failed
        ? "We could not load refunds right now. Try again in a moment."
        : "No refunds for this event. Refunds show here if a buyer is refunded or the event is cancelled."}
    </p>
  );
}

export function RefundsCancelledScreen({
  organiserName = SAMPLE_ORGANISER,
  backHref = "/organizer",
  viewHref = "/e/accra-sunset-sessions",
  eventLine = "Accra Sunset Sessions · cancelled 6:40 PM",
  live,
}: {
  organiserName?: string;
  backHref?: string;
  viewHref?: string;
  eventLine?: string;
  /** Real refund data. Omitted only by the design preview frames. */
  live?: LiveRefunds;
}) {
  const refunded = live ? live.refunded : 9;
  const inProgress = live ? live.inProgress : 1;
  const needsBuyer = live ? live.needsBuyer : 1;
  const rows = live ? live.rows : RP1_ROWS;
  const meter = live
    ? `${formatCedis(live.refundedPesewas)} of ${formatCedis(live.totalPesewas)} back to buyers`
    : "GH¢ 2,250.00 of GH¢ 2,750.00 back to buyers";
  const width = live ? refundPercent(live.refundedPesewas, live.totalPesewas) : "81.8%";
  return (
    <MoneyPage organiserName={organiserName} viewHref={viewHref}>
      <div className="mn-solo">
        <TitleBar title="Refunds" backHref={backHref} />
        <p className="mn-lead">{eventLine}</p>
        <div className="mn-stats mn-stats-3">
          <div>
            <p>Refunded</p>
            <strong>{refunded}</strong>
          </div>
          <div>
            <p>In progress</p>
            <strong>{inProgress}</strong>
          </div>
          <div>
            <p>Needs buyer</p>
            <strong>{needsBuyer}</strong>
          </div>
        </div>
        <div className="mn-meter" aria-hidden="true">
          <span style={{ width }} />
        </div>
        <p className="mn-meter-label">{meter}</p>
        {live && rows.length === 0 ? <RefundsEmpty failed={live.failed} /> : <RefundList rows={rows} />}
        <p className="mn-note">
          If a refund fails, we ask the buyer for a new MoMo number by email and WhatsApp. You don&apos;t need to do
          anything.
        </p>
      </div>
    </MoneyPage>
  );
}

export function RefundsProgressScreen({
  organiserName = SAMPLE_ORGANISER,
  backHref = "/organizer",
  viewHref = "/e/accra-sunset-sessions",
  eventLine = "Kasa Collective Live · refunds after reports",
  live,
}: {
  organiserName?: string;
  backHref?: string;
  viewHref?: string;
  eventLine?: string;
  /** Real refund data. Omitted only by the design preview frames. */
  live?: LiveRefunds;
}) {
  const refunded = live ? live.refunded : 36;
  const inProgress = live ? live.inProgress : 24;
  const rows = live ? live.rows : RP1W_ROWS;
  const meter = live
    ? `${formatCedis(live.refundedPesewas)} of ${formatCedis(live.totalPesewas)} back to buyers`
    : "GH¢ 9,000.00 of GH¢ 15,000.00 back to buyers";
  const width = live ? refundPercent(live.refundedPesewas, live.totalPesewas) : "60%";
  return (
    <MoneyPage organiserName={organiserName} viewHref={viewHref}>
      <div className="mn-solo">
        <TitleBar title="Refunds" backHref={backHref} />
        <p className="mn-lead">{eventLine}</p>
        <div className="mn-stats mn-stats-2">
          <div>
            <p>Refunded</p>
            <strong>{refunded}</strong>
          </div>
          <div>
            <p>In progress</p>
            <strong>{inProgress}</strong>
          </div>
        </div>
        <div className="mn-meter" aria-hidden="true">
          <span style={{ width }} />
        </div>
        <p className="mn-meter-label">{meter}</p>
        {live ? (
          live.needsBuyer > 0 ? (
            <div className="mn-warn mn-warn-plain" role="status">
              <div>
                <h2>Some refunds need the buyer</h2>
                <p>
                  {live.needsBuyer} {live.needsBuyer === 1 ? "refund" : "refunds"} could not reach the buyer&apos;s MoMo
                  or card. We ask the buyer for new details by email and WhatsApp. You don&apos;t need to do anything.
                </p>
              </div>
            </div>
          ) : null
        ) : (
          <div className="mn-warn mn-warn-plain" role="status">
            <div>
              <h2>Refund in progress</h2>
              <p>
                GH¢ 9,000.00 came out of money we were releasing to you for an event that ended cleanly. The other GH¢
                6,000.00 is more than the GH¢ 2,000.00 you can owe us, so My Ticket checks it first. Those buyers see
                &quot;Refund in progress&quot;.
              </p>
              <p>
                You owe the GH¢ 6,000.00. We take it only from money we release to you after an event ends cleanly, never
                from ticket money held for an event that hasn&apos;t happened yet. Or pay it back by MoMo.
              </p>
            </div>
          </div>
        )}
        {live && rows.length === 0 ? <RefundsEmpty failed={live.failed} /> : <RefundList rows={rows} />}
        <p className="mn-note">Ticket price only. Fees are non-refundable. We&apos;ll email you when every refund is done.</p>
      </div>
    </MoneyPage>
  );
}

export function PayoutFailedScreen({
  organiserName = SAMPLE_ORGANISER,
  backHref = "/organizer/payouts",
  viewHref = "/e/accra-sunset-sessions",
  changeHref = "/organizer/payouts/change",
}: {
  organiserName?: string;
  backHref?: string;
  viewHref?: string;
  changeHref?: string;
}) {
  return (
    <MoneyPage organiserName={organiserName} viewHref={viewHref}>
      <div className="mn-split">
        <div className="mn-copy">
          <TitleBar title="Payouts" backHref={backHref} />
          <div className="mn-danger" role="alert">
            <Glyph name="alert" />
            <div>
              <h2>Your payout didn&apos;t go through</h2>
              <p>
                We sent GH¢ 2,750.00 to MTN MoMo 024 ••• 0142 and it came back. Your money is safe: it&apos;s held again
                for you.
              </p>
            </div>
          </div>
          <dl className="mn-facts">
            <div>
              <dt>Event</dt>
              <dd>Accra Sunset Sessions</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>
                <strong>GH¢ 2,750.00</strong>
              </dd>
            </div>
            <div>
              <dt>Tried</dt>
              <dd>Wed 23 Dec, 1:05 AM</dd>
            </div>
            <div>
              <dt>Reason from Paystack</dt>
              <dd>Wallet couldn&apos;t receive it</dd>
            </div>
            <div>
              <dt>Reference</dt>
              <dd>MT-PO-7Q2K</dd>
            </div>
          </dl>
          <p className="mn-icon-line">
            <Glyph name="refresh" />
            <span>We try once more after a check. If it fails again, My Ticket contacts you.</span>
          </p>
          <p className="mn-icon-line">
            <Glyph name="card" />
            <span>
              Check the number and name, or change your payout account. A new account waits 24 hours before we pay into
              it.
            </span>
          </p>
          <div className="mn-phone-actions">
            <HelpLine />
            <Link className="mn-btn" href={changeHref}>
              Change payout account
            </Link>
            <Link className="mn-soft" href="/help">
              Contact support
            </Link>
          </div>
        </div>
        <div className="mn-rail">
          <Link className="mn-btn" href={changeHref}>
            Change payout account
          </Link>
          <Link className="mn-soft" href="/help">
            Contact support
          </Link>
        </div>
      </div>
    </MoneyPage>
  );
}

export function MoneyOwedScreen({
  organiserName = SAMPLE_ORGANISER,
  backHref = "/organizer",
  viewHref = "/e/accra-sunset-sessions",
  payHref = "/preview/g1/db3",
  refundsHref = "/preview/g1/rp1w",
}: {
  organiserName?: string;
  backHref?: string;
  viewHref?: string;
  payHref?: string;
  refundsHref?: string;
}) {
  return (
    <MoneyPage organiserName={organiserName} viewHref={viewHref}>
      <div className="mn-split">
        <div className="mn-copy">
          <TitleBar title="Money owed" backHref={backHref} />
          <p className="mn-lead">Kasa Collective · since Tue 22 Dec</p>
          <p className="mn-figure">GH¢ 6,000.00</p>
          <p className="mn-body">
            Kasa Collective Live was paid out, then 60 buyers were refunded after &quot;didn&apos;t happen&quot; reports.
            GH¢ 9,000.00 came out of money we were releasing to you. The rest is owed.
          </p>
          <h2 className="mn-kicker">HOW IT GETS PAID BACK</h2>
          <p className="mn-icon-line">
            <Glyph name="clock" />
            <span>
              From money we release to you after your next event ends cleanly. Never from ticket money held for an event
              that hasn&apos;t happened yet.
            </span>
          </p>
          <p className="mn-icon-line">
            <Glyph name="wallet" />
            <span>Or pay it back now by MoMo or a payment link.</span>
          </p>
          <div className="mn-warn" role="alert">
            <Glyph name="alert" />
            <div>
              <h2>While you owe</h2>
              <p>
                Sales on all your events are paused. New events, payout-account changes and limit raises are blocked. Not
                paid back by <strong>Tue 5 Jan</strong>: your account is frozen.
              </p>
            </div>
          </div>
          <div className="mn-phone-actions">
            <HelpLine />
            <Link className="mn-btn" href={payHref}>
              Pay it back
            </Link>
            <Link className="mn-soft" href={refundsHref}>
              See refunds
            </Link>
          </div>
        </div>
        <div className="mn-rail">
          <Link className="mn-btn" href={payHref}>
            Pay it back
          </Link>
          <Link className="mn-soft" href={refundsHref}>
            See refunds
          </Link>
        </div>
      </div>
    </MoneyPage>
  );
}

export function SalesPausedDebtScreen({
  organiserName = SAMPLE_ORGANISER,
  backHref = "/organizer",
  viewHref = "/e/accra-sunset-sessions",
  payHref = "/preview/g1/db3",
}: {
  organiserName?: string;
  backHref?: string;
  viewHref?: string;
  payHref?: string;
}) {
  return (
    <MoneyPage organiserName={organiserName} viewHref={viewHref}>
      <div className="mn-solo">
        <div className="mn-event-bar">
          <BackButton href={backHref} />
          <span className="mn-pause-pill">Sales paused</span>
          <button className="og-icon" type="button" aria-label="Share">
            <Glyph name="share" size={16} />
          </button>
        </div>
        <h1 className="mn-event-title">Rooftop New Year</h1>
        <p className="mn-lead">Thu 31 Dec · 9 days to go</p>
        <div className="mn-warn" role="alert">
          <Glyph name="alert" />
          <div>
            <h2>Sales paused on all your events</h2>
            <p>
              You owe GH¢ 6,000.00 from refunds after Kasa Collective Live. Buyers see &quot;Sales paused&quot; and can
              join the waitlist. Tickets already sold keep working.
            </p>
          </div>
        </div>
        <Link className="mn-btn mn-btn-cream" href={payHref}>
          Pay it back
        </Link>
        <h2 className="mn-why">Why is this paused?</h2>
        <div className="mn-stats mn-stats-2">
          <div>
            <p>Sold</p>
            <strong>24 / 200</strong>
          </div>
          <div>
            <p>Held for this event</p>
            <strong>GH¢ 9,600.00</strong>
          </div>
        </div>
        <p className="mn-note">Money held for Rooftop New Year stays for its buyers. It isn&apos;t used for what you owe.</p>
        <p className="mn-note">Blocked until it&apos;s paid back: new events, payout-account changes, limit raises.</p>
      </div>
    </MoneyPage>
  );
}

export function PayBackScreen({
  organiserName = SAMPLE_ORGANISER,
  backHref = "/preview/g1/db1",
  viewHref = "/e/accra-sunset-sessions",
}: {
  organiserName?: string;
  backHref?: string;
  viewHref?: string;
}) {
  return (
    <MoneyPage organiserName={organiserName} viewHref={viewHref}>
      <div className="mn-split">
        <div className="mn-copy">
          <TitleBar title="Pay it back" backHref={backHref} />
          <p className="mn-lead">Kasa Collective owes</p>
          <p className="mn-figure">GH¢ 6,000.00</p>
          <PayBackChoices />
          <dl className="mn-facts">
            <div>
              <dt>Owed</dt>
              <dd>GH¢ 6,000.00</dd>
            </div>
            <div>
              <dt>Payment fee</dt>
              <dd>
                <span className="mn-fee">TO CONFIRM</span>
              </dd>
            </div>
          </dl>
          <p className="mn-icon-line">
            <Glyph name="check" />
            <span>Sales reopen within minutes once Paystack confirms the payment.</span>
          </p>
          <p className="mn-icon-line">
            <Glyph name="shield" />
            <span>Only pay here or through a myticket.gh link. We never ask you to pay a personal number.</span>
          </p>
          <div className="mn-phone-actions">
            <HelpLine />
            <GatedPayButton label="Pay GH¢ 6,000.00 with MoMo" />
          </div>
        </div>
        <div className="mn-rail">
          <GatedPayButton label="Pay GH¢ 6,000.00 with MoMo" />
        </div>
      </div>
    </MoneyPage>
  );
}

export function PayoutConfirmScreen({ error = false }: { error?: boolean }) {
  return (
    <div className="mn-confirm-host">
      <PayoutChangeScreen
        label="MTN MoMo 024 ••• 0142 · KWESI ASANTE"
        accountName="Kwesi Asante"
        newNumber="+233 20 555 0177"
        backHref="/organizer/payouts"
        organiserName={SAMPLE_ORGANISER}
      />
      <ConfirmDialog error={error} initialCode={error ? "731906" : "73"} closeHref="/preview/g1/po1" />
    </div>
  );
}
