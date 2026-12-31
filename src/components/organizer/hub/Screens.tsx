import type { ReactNode } from "react";
import Link from "next/link";
import { ProfileAvatar } from "@/components/organizer/ProfileAvatar";

import { formatCedis, quoteOrder } from "@/lib/fees/quote";

import { EventFilters, type MyEventRow } from "./EventFilters";
import { HubFrame } from "./Frame";
import { Glyph, type GlyphName } from "./Glyphs";

export type { MyEventRow };

export const SAMPLE_ORGANISER = "Kasa Collective";

export type HubLink = {
  href: string;
  icon: GlyphName;
  title: string;
  detail: string;
};

export type HubTier = {
  name: string;
  pricePesewas: number;
  admitsCount: number;
  soldLabel: string;
  period: string;
};

export type ManageHubModel = {
  organiserName: string;
  viewHref: string;
  backHref: string;
  title: string;
  when: string;
  sold: number;
  capacity: number;
  salesPesewas: number;
  checkedIn: number;
  dashboardHref: string;
  shareHref: string;
  editHref?: string;
  changeDateHref?: string;
  scanHref: string;
  ticketsHref: string;
  addTicketHref: string;
  links: HubLink[];
  tiers: HubTier[];
  actionsHref?: string;
  onMore?: ReactNode;
  overlay?: ReactNode;
  /** Overrides the "On sale" badge, e.g. "Draft" before publishing. */
  statusLabel?: string;
  posterUrl?: string | null;
};

function buyerPays(pricePesewas: number, admitsCount: number): string {
  if (pricePesewas === 0) return "Free";
  return formatCedis(quoteOrder([{ unitPricePesewas: pricePesewas, quantity: 1, admitsCount }]).buyerTotalPesewas);
}

function Jump({ item }: { item: HubLink }) {
  return (
    <Link className="hb-jump" href={item.href}>
      <i>
        <Glyph name={item.icon} />
      </i>
      <span>
        <strong>{item.title}</strong>
        <span className="hb-sub">{item.detail}</span>
      </span>
      <span className="hb-chev" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}

export function ManageHubScreen(model: ManageHubModel) {
  const more = model.onMore ?? (
    <Link className="hb-more" href={model.actionsHref ?? "#"} aria-label="Event actions">
      <Glyph name="more" />
    </Link>
  );
  return (
    <HubFrame organiserName={model.organiserName} viewHref={model.viewHref} title="Manage event" backHref={model.backHref} more={more} solo overlay={model.overlay}>
      <div className="hb-event">
        <div className="hb-thumb" aria-hidden="true">
          {model.posterUrl && !model.posterUrl.includes("example-poster") ? (
            <img className="hb-thumb-img" src={model.posterUrl} alt="" />
          ) : (
            <>
              SUN
              <br />
              SET
            </>
          )}
        </div>
        <div>
          <h2 style={{ margin: 0, fontSize: 16 }}>{model.title}</h2>
          <span className="hb-sub">{model.when}</span>
        </div>
        <span className={model.statusLabel ? "hb-pill is-draft" : "hb-pill"}>{model.statusLabel ?? "On sale"}</span>
      </div>
      <div className="hb-stats">
        <div className="hb-stat">
          <span>Sold</span>
          <strong>
            {model.sold} / {model.capacity}
          </strong>
        </div>
        <div className="hb-stat">
          <span>Sales</span>
          <strong>{formatCedis(model.salesPesewas)}</strong>
        </div>
        <div className="hb-stat">
          <span>Checked in</span>
          <strong>{model.checkedIn}</strong>
        </div>
      </div>
      <Link className="hb-dash" href={model.dashboardHref}>
        See dashboard
      </Link>
      <div className="hb-tools">
        <Link className="hb-tool" href={model.shareHref}>
          <Glyph name="share" size={16} /> Share
        </Link>
        {model.editHref ? (
          <Link className="hb-tool" href={model.editHref}>
            <Glyph name="edit" size={16} /> Edit
          </Link>
        ) : model.changeDateHref ? (
          <Link className="hb-tool" href={model.changeDateHref}>
            <Glyph name="cal" size={16} /> Change date
          </Link>
        ) : null}
        <Link className="hb-tool" href={model.scanHref}>
          <Glyph name="scan" size={16} /> Scan
        </Link>
      </div>
      <div className="hb-split">
        <div className="hb-list">
          {model.links.map((item) => (
            <Jump key={item.title} item={item} />
          ))}
        </div>
        <div className="hb-table-wrap">
          <div className="hb-table-head">
            <h2>Tickets and sales periods</h2>
            <Link className="hb-add" href={model.addTicketHref}>
              + Add ticket type
            </Link>
          </div>
          <table className="hb-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Price</th>
                <th>Buyer pays</th>
                <th>Sold</th>
                <th>Sales period</th>
              </tr>
            </thead>
            <tbody>
              {model.tiers.map((tier) => (
                <tr key={tier.name}>
                  <td>{tier.name}</td>
                  <td>{tier.pricePesewas === 0 ? "Free" : formatCedis(tier.pricePesewas)}</td>
                  <td>{buyerPays(tier.pricePesewas, tier.admitsCount)}</td>
                  <td>{tier.soldLabel}</td>
                  <td>{tier.period}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </HubFrame>
  );
}

export function EventActionsSheet({
  title,
  closeHref,
  editHref,
  dateHref,
  duplicateHref,
  cancelHref,
  changesLeft,
  onClose,
}: {
  title: string;
  closeHref: string;
  editHref?: string;
  dateHref: string;
  duplicateHref: string;
  cancelHref: string;
  changesLeft: number;
  onClose?: () => void;
}) {
  return (
    <>
      {onClose ? (
        <button className="hb-sheet-back" type="button" aria-label="Close event actions" onClick={onClose} />
      ) : (
        <Link className="hb-sheet-back" href={closeHref} aria-label="Close event actions" />
      )}
      <div className="hb-sheet" role="dialog" aria-modal="true" aria-labelledby="event-actions-title">
        <div className="hb-grab" aria-hidden="true" />
        <h2 id="event-actions-title">{title}</h2>
        {onClose ? (
          <button className="hb-icon hb-sheet-close" type="button" aria-label="Close" onClick={onClose}>
            <Glyph name="close" />
          </button>
        ) : (
          <Link className="hb-icon hb-sheet-close" href={closeHref} aria-label="Close">
            <Glyph name="close" />
          </Link>
        )}
        {editHref ? (
          <Link className="hb-act" href={editHref}>
            <i>
              <Glyph name="edit" />
            </i>
            <span>
              <strong>Edit event</strong>
              <span className="hb-sub">Name, date, venue, description</span>
            </span>
            <span className="hb-chev" aria-hidden="true">
              ›
            </span>
          </Link>
        ) : null}
        <Link className="hb-act" href={dateHref}>
          <i>
            <Glyph name="cal" />
          </i>
          <span>
            <strong>Move to a new date</strong>
            <span className="hb-sub">Date changes left: {changesLeft} of 2</span>
          </span>
          <span className="hb-chev" aria-hidden="true">
            ›
          </span>
        </Link>
        <Link className="hb-act" href={duplicateHref}>
          <i>
            <Glyph name="copy" />
          </i>
          <span>
            <strong>Duplicate event</strong>
            <span className="hb-sub">Copies tickets and hosts. New date.</span>
          </span>
          <span className="hb-chev" aria-hidden="true">
            ›
          </span>
        </Link>
        <Link className="hb-act is-danger" href={cancelHref}>
          <i>
            <Glyph name="ban" />
          </i>
          <span>
            <strong>Cancel event</strong>
            <span className="hb-sub">Refunds all buyers</span>
          </span>
          <span className="hb-chev" aria-hidden="true">
            ›
          </span>
        </Link>
      </div>
    </>
  );
}

export function CancelEventScreen({
  organiserName,
  title,
  closeHref,
  keepHref,
  orders,
  refundPesewas,
  bookingPesewas,
  paymentPesewas,
  heldPesewas,
  paidOutPesewas,
  confirmSlot,
  liveAction,
}: {
  organiserName: string;
  title: string;
  closeHref: string;
  keepHref: string;
  orders: number;
  refundPesewas: number;
  bookingPesewas: number;
  paymentPesewas: number;
  heldPesewas: number;
  paidOutPesewas: number;
  confirmSlot?: ReactNode;
  liveAction?: ReactNode;
}) {
  const action = liveAction ?? (
    <>
      <button className="hb-danger" type="button">
        Cancel event and refund {orders} buyers
      </button>
      <Link className="hb-soft" href={keepHref}>
        Keep event
      </Link>
    </>
  );
  return (
    <HubFrame
      organiserName={organiserName}
      viewHref="/e/accra-sunset-sessions"
      title="Cancel event"
      closeHref={closeHref}
      phoneAction={action}
      side={
        <>
          {action}
        </>
      }
    >
      <h2 className="hb-title">Cancel {title}?</h2>
      <p className="hb-lead">This can&apos;t be undone. Sales stop now and every ticket stops working.</p>
      <div className="hb-card">
        <div className="hb-kv">
          <span>Buyers refunded</span>
          <span>{orders} orders</span>
        </div>
        <div className="hb-kv">
          <span>Ticket price back to buyers</span>
          <span>{formatCedis(refundPesewas)}</span>
        </div>
        <p className="hb-fine">Mobile Money refunds go back to the wallet you paid with within 14 working days. Card refunds go back to the card you paid with.</p>
        <hr className="hb-rule" />
        <p className="hb-kicker">NON-REFUNDABLE FEES (BUYERS DON&apos;T GET THESE BACK)</p>
        <div className="hb-kv">
          <span>Booking fee (6% + GH¢ 1.50)</span>
          <span>{formatCedis(bookingPesewas)}</span>
        </div>
        <div className="hb-kv">
          <span>Payment fee (1.95%)</span>
          <span>{formatCedis(paymentPesewas)}</span>
        </div>
        <hr className="hb-rule" />
        <div className="hb-kv">
          <span>Held for this event</span>
          <span>{formatCedis(heldPesewas)}</span>
        </div>
        <div className="hb-kv">
          <span>Already paid out to you</span>
          <span>{formatCedis(paidOutPesewas)}</span>
        </div>
      </div>
      <p className="hb-warn">Buyers are refunded from the money we hold for this event. You owe nothing. You stay responsible for any refund after a payout.</p>
      {confirmSlot}
    </HubFrame>
  );
}

export function VisibilityScreen({
  organiserName,
  backHref,
  viewHref,
  eventId,
  visibility,
  capacity,
  waitlist,
  live,
}: {
  organiserName: string;
  backHref: string;
  viewHref: string;
  eventId: string;
  visibility: "public" | "private";
  capacity: number;
  waitlist: boolean;
  live: boolean;
}) {
  const save = live ? (
    <button className="hb-btn" type="submit" form="hb-visibility">
      Save
    </button>
  ) : (
    <button className="hb-btn" type="button">
      Save
    </button>
  );
  return (
    <HubFrame organiserName={organiserName} viewHref={viewHref} title="Visibility and capacity" backHref={backHref} phoneAction={save} side={save}>
      <form id="hb-visibility" action={live ? "/api/organizer" : undefined} method={live ? "post" : undefined}>
        {live ? (
          <>
            <input type="hidden" name="action" value="visibility" />
            <input type="hidden" name="eventId" value={eventId} />
          </>
        ) : null}
        <h2 className="hb-sec">Who can find it</h2>
        <label className={visibility === "public" ? "hb-choice is-on" : "hb-choice"}>
          <input type="radio" name="visibility" value="public" defaultChecked={visibility === "public"} />
          <span>
            <strong>Public</strong>
            <span>Listed on Discover, category pages and your profile</span>
          </span>
          <span className="hb-choice-ico">
            <Glyph name="globe" />
          </span>
        </label>
        <label className={visibility === "private" ? "hb-choice is-on" : "hb-choice"}>
          <input type="radio" name="visibility" value="private" defaultChecked={visibility === "private"} />
          <span>
            <strong>Private · link only</strong>
            <span>Hidden from Discover and search. Anyone with the link can buy.</span>
          </span>
          <span className="hb-choice-ico">
            <Glyph name="lock" />
          </span>
        </label>
        <h2 className="hb-sec">Capacity</h2>
        <div className="hb-cap">
          <input className="hb-field" name="capacity" inputMode="numeric" defaultValue={capacity} aria-label="Capacity" />
          <em>people max</em>
        </div>
        <p className="hb-fine">Total across all ticket types. Sales stop when it&apos;s reached.</p>
        <label className="hb-switch og-switch">
          <span>
            <strong>Open a waitlist when full</strong>
            <span>Freed spots go to the waitlist first</span>
          </span>
          <input name="waitlist" type="checkbox" defaultChecked={waitlist} />
          <span className="og-switch-ui" />
        </label>
      </form>
    </HubFrame>
  );
}

export function StartScreen({
  organiserName,
  firstName,
  initial,
  logoUrl,
  notice,
}: {
  organiserName: string;
  firstName: string;
  initial: string;
  logoUrl?: string | null;
  notice?: string | null;
}) {
  return (
    <HubFrame organiserName={organiserName} viewHref="/" title="My Ticket" hideBar solo>
      <div className="hb-hello">
        <strong>My Ticket</strong>
        <ProfileAvatar initial={initial} logoUrl={logoUrl} />
      </div>
      <h2 className="hb-hello-title">{firstName ? "Akwaaba, " + firstName : "Welcome"}</h2>
      {notice ? <p className="note note-danger" role="status">{notice}</p> : null}
      <p className="hb-lead">You have no events yet.</p>
      <section className="hb-card hb-free">
        <div className="hb-green-row">
          <div>
            <h2 className="hb-sec" style={{ marginTop: 0, color: "#ffffff" }}>
              Create a free event
            </h2>
            <p style={{ margin: "0 0 12px", fontWeight: 500 }}>Ready now. First 100 tickets free, extra tickets GH¢ 0.50 each (+1.95%).</p>
          </div>
          <Link className="hb-soft hb-on-green" href="/organizer/events/new">
            <Glyph name="plus" size={16} /> New free event
          </Link>
        </div>
      </section>
      <section className="hb-card" style={{ marginTop: 12 }}>
        <div className="hb-paid">
          <h2 className="hb-sec" style={{ marginTop: 0 }}>
            Sell paid tickets
          </h2>
          <span className="hb-lock">
            <Glyph name="lock" size={12} /> Locked
          </span>
        </div>
        <p className="hb-lead">Add where we send your money and your Ghana Card. It takes about 2 minutes.</p>
        <Link className="hb-btn" href="/organizer/get-paid">
          Set up Get paid
        </Link>
      </section>
      <section className="hb-card hb-limits" style={{ marginTop: 12 }}>
        <h2 className="hb-sec" style={{ marginTop: 0 }}>
          Limits for new organisers
        </h2>
        <p className="hb-lead" style={{ marginBottom: 0 }}>
          You can sell up to <strong>GH¢ 3,000.00</strong> in total until your first event ends cleanly: it sold <strong>GH¢ 500.00</strong> or more in paid tickets, had 20+ QR check-ins, wasn&apos;t cancelled, and has no open refund or dispute 72 hours after it ends. After that, up to <strong>GH¢ 10,000.00</strong> per event.
        </p>
      </section>
    </HubFrame>
  );
}

export function MyEventsScreen({
  organiserName,
  backHref,
  rows,
  payoutLine,
}: {
  organiserName: string;
  backHref: string;
  rows: MyEventRow[];
  payoutLine: string;
}) {
  return (
    <HubFrame organiserName={organiserName} viewHref="/" title="My events" backHref={backHref} plusHref="/organizer/events/new" solo>
      <EventFilters rows={rows} payoutLine={payoutLine} />
    </HubFrame>
  );
}

export function DateMoveScreen({
  organiserName,
  backHref,
  subtitle,
  changesLeft,
  startLabel,
  endLabel,
  untilLabel,
  buyers,
  refundBy,
  liveFields,
  actionDisabled = false,
}: {
  organiserName: string;
  backHref: string;
  subtitle: string;
  changesLeft: number;
  startLabel: string;
  endLabel: string;
  untilLabel: string;
  buyers: number;
  refundBy: string;
  liveFields?: ReactNode;
  actionDisabled?: boolean;
}) {
  const action = (
    <button className="hb-btn" type={liveFields ? "submit" : "button"} form={liveFields ? "hb-date" : undefined} disabled={actionDisabled}>
      Move date and tell buyers
    </button>
  );
  return (
    <HubFrame organiserName={organiserName} viewHref="/e/accra-sunset-sessions" title="Move to a new date" backHref={backHref} phoneAction={action} side={action}>
      <p className="hb-lead">{subtitle}</p>
      <div className="hb-card hb-kv">
        <strong>Date changes left: {changesLeft} of 2</strong>
        <span className="hb-sub">this one leaves {Math.max(0, changesLeft - 1)}</span>
      </div>
      {liveFields ?? (
        <>
          <label className="hb-label" htmlFor="new-start">
            New start
          </label>
          <div className="hb-cap">
            <span style={{ paddingLeft: 12 }}>
              <Glyph name="cal" />
            </span>
            <input className="hb-field" id="new-start" defaultValue={startLabel} readOnly />
          </div>
          <p className="hb-fine">Pick a date up to {untilLabel} (90 days from today). Later dates can&apos;t be picked.</p>
          <label className="hb-label" htmlFor="new-end">
            New end
          </label>
          <div className="hb-cap">
            <span style={{ paddingLeft: 12 }}>
              <Glyph name="clock" />
            </span>
            <input className="hb-field" id="new-end" defaultValue={endLabel} readOnly />
          </div>
        </>
      )}
      <div className="hb-amber">
        <h2>Every buyer chooses</h2>
        <p>
          <Glyph name="ticket" size={16} /> Keep the ticket for the new date. Nothing to do.
        </p>
        <p>
          <Glyph name="undo" size={16} /> Get the ticket price back if they ask within 14 days of today (by {refundBy}). Fees are non-refundable.
        </p>
      </div>
      <p className="hb-line">
        <Glyph name="card" size={16} />
        Refunds come out of the ticket money we hold for this event.
      </p>
      <p className="hb-line">
        <Glyph name="mail" size={16} />
        We tell all {buyers} buyers by email and WhatsApp straight away.
      </p>
      <p className="hb-line">
        <Glyph name="clock" size={16} />
        Each event can move at most 2 times, each time to within 90 days. Past that, the event counts as cancelled and buyers get the ticket price back.
      </p>
    </HubFrame>
  );
}

export function DateBlockedScreen({
  organiserName,
  backHref,
  cancelHref,
  manageHref,
  subtitle,
  dayLabel,
}: {
  organiserName: string;
  backHref: string;
  cancelHref: string;
  manageHref: string;
  subtitle: string;
  dayLabel: string;
}) {
  const action = (
    <>
      <Link className="hb-danger" href={cancelHref}>
        Cancel event
      </Link>
      <Link className="hb-soft" href={manageHref}>
        Back to Manage event
      </Link>
    </>
  );
  return (
    <HubFrame organiserName={organiserName} viewHref="/e/accra-sunset-sessions" title="Move to a new date" backHref={backHref} phoneAction={action} side={action}>
      <p className="hb-lead hb-nowrap">{subtitle}</p>
      <div className="hb-center">
        <div className="hb-empty-ico">
          <Glyph name="cal" size={26} />
        </div>
        <h2 className="hb-title">No date changes left</h2>
        <p className="hb-lead">This event has already moved 2 times (Date changes left: 0 of 2). An event can move at most 2 times, each time to within 90 days.</p>
      </div>
      <div className="hb-card">
        <p className="hb-line">
          <Glyph name="undo" size={16} />
          If you can&apos;t run it on {dayLabel}, cancel the event. Every buyer gets the ticket price back; fees are non-refundable.
        </p>
        <p className="hb-line">
          <Glyph name="card" size={16} />
          Refunds come out of the ticket money we hold for this event.
        </p>
      </div>
      <p className="hb-help">
        <Glyph name="help" size={16} />
        <span>
          Need help? <a href="/help">Help centre</a>
        </span>
      </p>
    </HubFrame>
  );
}

export function CancelledManageScreen({
  organiserName,
  backHref,
  title,
  when,
  refundsHref,
  duplicateHref,
  sent,
  total,
  waiting,
  heldPesewas,
}: {
  organiserName: string;
  backHref: string;
  title: string;
  when: string;
  refundsHref: string;
  duplicateHref: string;
  sent: number;
  total: number;
  waiting: number;
  heldPesewas: number;
}) {
  return (
    <HubFrame organiserName={organiserName} viewHref="/e/accra-sunset-sessions" title="Manage event" backHref={backHref} solo>
      <div className="hb-card hb-event" style={{ padding: 12 }}>
        <div className="hb-thumb is-muted" aria-hidden="true">
          SUN
          <br />
          SET
        </div>
        <div>
          <strong>{title}</strong>
          <span className="hb-sub">{when}</span>
        </div>
      </div>
      <span className="hb-pill is-cancel">Cancelled</span>
      <div className="hb-card">
        <div className="hb-kv">
          <span>Refunds sent</span>
          <span>
            {sent} of {total}
          </span>
        </div>
        <div className="hb-kv">
          <span>Waiting on buyers</span>
          <span>{waiting} (MoMo closed)</span>
        </div>
        <div className="hb-kv">
          <span>From held sales</span>
          <span>{formatCedis(heldPesewas)}</span>
        </div>
        <div className="hb-kv">
          <span>You owe</span>
          <span>{formatCedis(0)}</span>
        </div>
      </div>
      <div className="hb-list hb-plain" style={{ marginTop: 12 }}>
        <Jump item={{ href: refundsHref, icon: "refresh", title: "Refund progress", detail: "see each buyer" }} />
        <Jump item={{ href: duplicateHref, icon: "copy", title: "Duplicate as a new event", detail: "keeps tickets and details" }} />
      </div>
      <p className="hb-fine">
        Sales, scanning, sending and Featured stop for cancelled events. Any active Featured slot gets the Featured price back for unused days. The Payment fee isn&apos;t refunded.
      </p>
    </HubFrame>
  );
}

export function sampleManageLinks(base: string): HubLink[] {
  return [
    { href: `${base}/tickets`, icon: "ticket", title: "Tickets and sales periods", detail: "4 types · Early Bird ended 6 Dec" },
    { href: `${base}/share`, icon: "link", title: "Share kit", detail: "Short link and QR poster to print" },
    { href: `${base}/promoters`, icon: "trend", title: "Promoter links", detail: "3 links · 38 tickets sold" },
    { href: `${base}/lineup`, icon: "music", title: "Lineup and Good to know", detail: "3 artists · age, doors, dress code" },
    { href: `${base}/coupons/new`, icon: "tag", title: "Coupons", detail: "2 active · 4 used" },
    { href: `${base}/guests`, icon: "users", title: "Guests", detail: "11 going · search and check in" },
    { href: `${base}/gate`, icon: "users", title: "Hosts and gate staff", detail: "3 people" },
    { href: `${base}/featured`, icon: "spark", title: "Featured", detail: "1 active slot · Accra homepage" },
    { href: `${base}/whatsapp`, icon: "chat", title: "WhatsApp sales", detail: "On · code SUNSET19" },
    { href: `${base}/visibility`, icon: "globe", title: "Visibility and capacity", detail: "Public · 300 max" },
    { href: `${base}/getting-in`, icon: "door", title: "Getting in", detail: "Enter through Gate B…" },
    { href: `${base}/ticket-qr`, icon: "shield", title: "Ticket QR and Wallet", detail: "Rotating QR · Wallet backup on" },
  ];
}

export const SAMPLE_TIERS: HubTier[] = [
  { name: "Early Bird", pricePesewas: 15000, admitsCount: 1, soldLabel: "—", period: "Ended 6 Dec" },
  { name: "General Admission", pricePesewas: 25000, admitsCount: 1, soldLabel: "11 of 150", period: "Now – Sat 19 Dec, 6 PM" },
  { name: "Crew of 4", pricePesewas: 90000, admitsCount: 4, soldLabel: "0 of 15 crews", period: "Now – Sat 19 Dec, 6 PM" },
  { name: "VIP", pricePesewas: 60000, admitsCount: 1, soldLabel: "0 of 40 · hidden", period: "Opens 1 Dec" },
];
