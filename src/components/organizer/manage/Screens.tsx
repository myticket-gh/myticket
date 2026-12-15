import Link from "next/link";

import { formatCedis } from "@/lib/fees/quote";
import { qrPosterSvg } from "@/lib/organizer/qr-poster";
import { buyerPreview, FRAME_PACK_LINE, INSTRUCTIONS_MAX, type PromoterRow } from "@/lib/organizer/manage-data";
import { whatsappEventLink } from "@/lib/whatsapp/link";

import { CopyButton, DisplayAction, NetworkPicker } from "./Controls";
import { ManageFrame, SaveButton } from "./Frame";

const GETTING_IN =
  "Enter through Gate B on Cantonments Road (next to the bank). Parking at the back, GH¢\u00a010. Take the lift to floor 25. Have your live ticket open before you reach the gate.";

export const SAMPLE_ORGANISER = "Kasa Collective";

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="10" r="2.2" fill="currentColor" />
    </svg>
  );
}

function DownIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v12M7 12l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GettingInScreen({
  eventId,
  venue,
  instructions,
  holdersOnly,
  countLabel,
  backHref,
  viewHref,
  organiserName,
  live,
}: {
  eventId: string;
  venue: string;
  instructions: string;
  holdersOnly: boolean;
  countLabel?: string;
  backHref: string;
  viewHref: string;
  organiserName: string;
  live: boolean;
}) {
  const text = instructions;
  const shown = countLabel ?? `${text.length} / ${INSTRUCTIONS_MAX}`;
  return (
    <ManageFrame
      organiserName={organiserName}
      viewHref={viewHref}
      title="Getting in"
      backHref={backHref}
      pin
      action={<SaveButton cream form="mp-getting-in" />}
    >
      <form id="mp-getting-in" action="/api/organizer" method="post">
        <input type="hidden" name="action" value="getting-in" />
        <input type="hidden" name="eventId" value={eventId} />
        <label className="mp-label" htmlFor="venue">
          Venue
        </label>
        <div className="mp-field-icon">
          <PinIcon />
          <input className="mp-field" id="venue" name="venue" defaultValue={venue} maxLength={120} />
        </div>
        <label className="mp-label" htmlFor="instructions">
          Instructions
        </label>
        <textarea className="mp-area" id="instructions" name="instructions" defaultValue={text} maxLength={INSTRUCTIONS_MAX} />
        <p className="mp-count">{shown}</p>
        <label className="og-switch">
          <span>
            Only show to ticket holders
            <span className="mp-sub">On the ticket, email and day-of reminder</span>
          </span>
          <input name="holdersOnly" type="checkbox" defaultChecked={holdersOnly} />
          <span className="og-switch-ui" />
        </label>
        <h2 className="mp-label">Buyers see it like this</h2>
        <div className="mp-card mp-preview">
          <svg className="mp-door" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 3h9a2 2 0 0 1 2 2v14H6V3Z" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M15 12h.01" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <div>
            <h2>Getting in</h2>
            <p>{buyerPreview(text) || "Your instructions show here."}</p>
            {live ? (
              <a className="mp-more" href="#instructions">
                Read more
              </a>
            ) : (
              <span className="mp-more">Read more</span>
            )}
          </div>
        </div>
      </form>
    </ManageFrame>
  );
}

export function TicketQrScreen({
  eventId,
  title,
  fixedQr,
  walletBackup,
  locked,
  backHref,
  viewHref,
  organiserName,
}: {
  eventId: string;
  title: string;
  fixedQr: boolean;
  walletBackup: boolean;
  locked: boolean;
  backHref: string;
  viewHref: string;
  organiserName: string;
}) {
  return (
    <ManageFrame organiserName={organiserName} viewHref={viewHref} title="Ticket QR and Wallet" backHref={backHref} pin action={<SaveButton form="mp-ticket-qr" />}>
      <form id="mp-ticket-qr" action="/api/organizer" method="post">
        <input type="hidden" name="action" value="ticket-qr" />
        <input type="hidden" name="eventId" value={eventId} />
        <p className="mp-meta">How tickets for {title} get scanned at the gate.</p>
        <h2 className="mp-label">QR mode</h2>
        <label className="mp-choice">
          <input type="radio" name="qrMode" value="rotating" defaultChecked={!fixedQr} />
          <span>
            <strong>Rotating QR</strong>
            <span>The live ticket QR keeps changing. Works offline. On by default.</span>
          </span>
        </label>
        <label className="mp-choice">
          <input type="radio" name="qrMode" value="fixed" defaultChecked={fixedQr} disabled={locked && !fixedQr} />
          <span>
            <strong>Fixed QR</strong>
            <span>One QR that doesn&apos;t change. A screenshot gets in once: the first scan wins. Only for small, low-risk events.</span>
          </span>
        </label>
        <p className="mp-meta">The QR mode locks once tickets go on sale. My Ticket can turn Fixed QR off for a flagged event.</p>
        <label className="og-switch">
          <span>
            Allow Wallet backup QR
            <span className="mp-sub">Guests can add a fixed, single-use QR to Apple Wallet. First scan admits, later scans show &quot;Already scanned&quot;.</span>
          </span>
          <input name="wallet" type="checkbox" defaultChecked={walletBackup} />
          <span className="og-switch-ui" />
        </label>
        <div className="mp-note">
          <p>On by default. Turn it off for high-risk events (big demand, resale worries). Guests then use only the live rotating QR and their backup code.</p>
        </div>
        <p className="mp-meta">Turning it off only affects new passes. Passes already added keep working.</p>
      </form>
    </ManageFrame>
  );
}

export function WhatsappScreen({
  eventId,
  sales,
  code,
  canEdit,
  backHref,
  viewHref,
  organiserName,
  slug,
}: {
  eventId: string;
  sales: boolean;
  code: string;
  canEdit: boolean;
  backHref: string;
  viewHref: string;
  organiserName: string;
  slug: string;
}) {
  const share = whatsappEventLink(code || slug);
  return (
    <ManageFrame organiserName={organiserName} viewHref={viewHref} title="WhatsApp sales" backHref={backHref} pin action={<SaveButton form="mp-whatsapp" />}>
      <form id="mp-whatsapp" action="/api/organizer" method="post">
        <input type="hidden" name="action" value="whatsapp-sales" />
        <input type="hidden" name="eventId" value={eventId} />
        <div className="mp-card mp-switch-card">
          <div>
            <strong>Sell on WhatsApp</strong>
            <p>Buyers can pick tickets and pay by MoMo in the My Ticket chat.</p>
          </div>
          <label className="og-switch">
            <input name="sales" type="checkbox" defaultChecked={sales} disabled={!canEdit} />
            <span className="og-switch-ui" />
          </label>
        </div>
        <p className="mp-kicker">EVENT CODE</p>
        <div className="mp-code">
          <label className="mp-sr" htmlFor="wa-code">
            Event code
          </label>
          <input className="mp-field" id="wa-code" name="code" defaultValue={code.toUpperCase()} readOnly={!canEdit} maxLength={16} style={{ border: 0, padding: 0, fontWeight: 700, fontSize: 22, background: "transparent" }} />
          <CopyButton value={code.toUpperCase()} icon />
        </div>
        <p className="mp-meta">Buyers can type this code in the My Ticket chat, or tap &quot;Get tickets on WhatsApp&quot; on your event page.</p>
        <a className="mp-soft" href={share} style={{ marginTop: 14 }}>
          Share WhatsApp link
        </a>
        <p className="mp-kicker">RULES</p>
        <ul className="mp-rules">
          <li>Up to 10 tickets per order, and per phone number for this event.</li>
          <li>Tickets are held for 10 minutes while the buyer pays.</li>
          <li>Same prices, coupons, waitlist and limits as your event page.</li>
        </ul>
        {canEdit ? null : <p className="mp-meta">Only the event owner can change WhatsApp sales.</p>}
      </form>
    </ManageFrame>
  );
}

export async function ShareScreen({
  eventId,
  title,
  whenLine,
  code,
  posterTitle,
  backHref,
  viewHref,
  organiserName,
  pdfHref,
  pngHref,
}: {
  eventId: string;
  title: string;
  whenLine: string;
  code: string;
  posterTitle: string;
  backHref: string;
  viewHref: string;
  organiserName: string;
  pdfHref: string;
  pngHref: string;
}) {
  const url = `https://myticket.gh/s/${code}`;
  const qr = await qrPosterSvg(url);
  const wa = `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`;
  return (
    <ManageFrame
      organiserName={organiserName}
      viewHref={viewHref}
      title="Share your event"
      backHref={backHref}
      action={
        <a className="mp-wa" href={wa}>
          Share on WhatsApp
        </a>
      }
    >
      <p className="mp-label">Short link</p>
      <div className="mp-code">
        <span>{url.replace("https://", "")}</span>
        <CopyButton value={url} />
      </div>
      <p className="mp-meta">Opens your event page. Works on any phone, with or without the app.</p>
      <h2 className="mp-label">QR poster</h2>
      <article className="mp-poster" aria-label={`${title} poster`}>
        <div className="mp-poster-art">
          {posterTitle.split("\n").map((line) => (
            <span key={line}>
              {line}
              <br />
            </span>
          ))}
        </div>
        <p className="mp-poster-when">{whenLine}</p>
        <div className="mp-poster-qr" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="mp-poster-scan">
          Scan to buy tickets
          <br />
          myticket.gh/s/{code}
        </p>
      </article>
      <p className="mp-meta" style={{ textAlign: "center" }}>
        A4, ready to print. The QR opens the event page. It is not a ticket.
      </p>
      <div className="mp-stack">
        <a className="mp-btn mp-cream-dark" href={pdfHref}>
          <DownIcon /> Download poster (PDF, A4)
        </a>
        <a className="mp-soft" href={pngHref}>
          <DownIcon /> Download QR only (PNG)
        </a>
      </div>
      <p className="mp-sr">{eventId}</p>
    </ManageFrame>
  );
}

export function PromotersScreen({
  eventId,
  code,
  rows,
  sheet,
  backHref,
  viewHref,
  organiserName,
  eventTitle,
  newHref,
  closeHref,
  defaultName = "",
  defaultCode = "",
}: {
  eventId: string;
  code: string;
  rows: PromoterRow[];
  sheet: boolean;
  backHref: string;
  viewHref: string;
  organiserName: string;
  eventTitle: string;
  newHref: string;
  closeHref: string;
  defaultName?: string;
  defaultCode?: string;
}) {
  const tickets = rows.reduce((sum, row) => sum + row.tickets, 0);
  const sales = rows.reduce((sum, row) => sum + row.salesPesewas, 0);
  return (
    <ManageFrame
      organiserName={organiserName}
      viewHref={viewHref}
      title="Promoter links"
      backHref={sheet ? backHref : backHref}
      action={
        sheet ? null : (
          <Link className="mp-btn" href={newHref}>
            + New promoter link
          </Link>
        )
      }
    >
      {sheet ? (
        <div className="mp-sheet-layer">
          <div className="mp-sheet-back" />
        </div>
      ) : null}
      {sheet ? null : (
        <>
          <p className="mp-meta">Give each promoter their own link. You see opens and tickets sold per link, so you know who to pay.</p>
          <div className="mp-stats">
            <div className="mp-stat">
              <span>From links</span>
              <strong>{tickets}</strong>
            </div>
            <div className="mp-stat">
              <span>Sales</span>
              <strong>{formatCedis(sales)}</strong>
            </div>
          </div>
          <div className="mp-phone-table">
            {rows.map((row) => (
              <div className="mp-promoter" key={row.id}>
                <div>
                  <strong>{row.name}</strong>
                  <span className="mp-sub">…/s/{code}?p={row.code}</span>
                  <span className="mp-sub">{row.opens} opens</span>
                </div>
                <div className="mp-promoter-side">
                  <strong>{row.tickets} tickets</strong>
                  <span className="mp-sub">{formatCedis(row.salesPesewas)}</span>
                </div>
              </div>
            ))}
          </div>
          <table className="mp-table mp-desktop-table">
            <thead>
              <tr>
                <th>Promoter link</th>
                <th>Link and opens</th>
                <th className="num">Sales</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>
                    …/s/{code}?p={row.code} · {row.opens} opens
                  </td>
                  <td className="num">
                    {row.tickets} tickets
                    <span>{formatCedis(row.salesPesewas)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mp-note">
            <p>A sale counts for a link when the buyer pays within 7 days of opening it. The last link opened wins.</p>
            <p>Promoters never see buyers&apos; names, phones or emails. Paying promoters is between you and them.</p>
          </div>
        </>
      )}
      {sheet ? (
        <section className="mp-sheet" role="dialog" aria-modal="true" aria-labelledby="new-promoter">
          <div className="mp-grab" />
          <div className="mp-sheet-head">
            <div>
              <h2 id="new-promoter">New promoter link</h2>
              <p className="mp-meta">{eventTitle}</p>
            </div>
            <Link className="og-icon" href={closeHref} aria-label="Close">
              ×
            </Link>
          </div>
          <form action="/api/organizer" method="post">
            <input type="hidden" name="action" value="promoter-link" />
            <input type="hidden" name="eventId" value={eventId} />
            <label className="mp-label" htmlFor="promoter-name">
              Promoter name
            </label>
            <input className="mp-field" id="promoter-name" name="name" required maxLength={80} defaultValue={defaultName} />
            <label className="mp-label" htmlFor="promoter-code">
              Link code
            </label>
            <input className="mp-field" id="promoter-code" name="code" required maxLength={24} pattern="[A-Za-z0-9]+" defaultValue={defaultCode} />
            <p className="mp-meta">
              Letters and numbers only. The link will be myticket.gh/s/{code}?p={defaultCode}
            </p>
            <label className="mp-label" htmlFor="promoter-note">
              Note for you (optional)
            </label>
            <input className="mp-field" id="promoter-note" name="note" maxLength={160} placeholder="10% of ticket price" />
            <div style={{ marginTop: 16 }}>
              <SaveButton label="Create link" />
            </div>
          </form>
        </section>
      ) : null}
    </ManageFrame>
  );
}

export function ManageFreeScreen({
  title,
  when,
  used,
  allowance,
  going,
  hosts,
  packHref,
  guestsHref,
  hostsHref,
  backHref,
  viewHref,
  organiserName,
}: {
  title: string;
  when: string;
  used: number;
  allowance: number;
  going: number;
  hosts: number;
  packHref: string;
  guestsHref: string;
  hostsHref: string;
  backHref: string;
  viewHref: string;
  organiserName: string;
}) {
  const width = allowance > 0 ? Math.min(100, Math.round((used / allowance) * 100)) : 0;
  return (
    <ManageFrame organiserName={organiserName} viewHref={viewHref} title="Manage event" backHref={backHref} solo>
      <div className="mp-card mp-event">
        <div className="mp-thumb" aria-hidden="true" />
        <div>
          <strong>{title}</strong>
          <span className="mp-sub">{when}</span>
        </div>
      </div>
      <section className="mp-warn" aria-labelledby="free-running">
        <h2 id="free-running">
          {used} of {allowance} free tickets used
        </h2>
        <p>When they run out, sign-ups stop. Add a pack to keep them open.</p>
        <div className="mp-meter" aria-hidden="true">
          <span style={{ width: `${width}%` }} />
        </div>
        <Link className="mp-btn mp-cream-dark" href={packHref}>
          Add a pack
        </Link>
      </section>
      <Link className="mp-jump" href={guestsHref}>
        <i aria-hidden="true">☺</i>
        <span className="mp-jump-copy">
          <strong>Guests</strong>
          <span className="mp-sub">{going} going</span>
        </span>
        <span className="mp-chev" aria-hidden="true">›</span>
      </Link>
      <Link className="mp-jump" href={hostsHref}>
        <i aria-hidden="true">☺</i>
        <span className="mp-jump-copy">
          <strong>Hosts and gate staff</strong>
          <span className="mp-sub">{hosts} people</span>
        </span>
        <span className="mp-chev" aria-hidden="true">›</span>
      </Link>
    </ManageFrame>
  );
}

export function DashboardFreeScreen({
  title,
  when,
  used,
  allowance,
  today,
  packHref,
  gateHref,
  guestsHref,
  shareHref,
  backHref,
  viewHref,
  organiserName,
}: {
  title: string;
  when: string;
  used: number;
  allowance: number;
  today: number;
  packHref: string;
  gateHref: string;
  guestsHref: string;
  shareHref: string;
  backHref: string;
  viewHref: string;
  organiserName: string;
}) {
  const left = Math.max(0, allowance - used);
  const width = allowance > 0 ? Math.min(100, Math.round((used / allowance) * 100)) : 0;
  return (
    <ManageFrame organiserName={organiserName} viewHref={viewHref} title={title} backHref={backHref} solo>
      <div className="mp-tools">
        <span className="mp-pill">Free · open</span>
        <Link className="mp-icon-btn" href={shareHref} aria-label="Share event">
          ↑
        </Link>
      </div>
      <p className="mp-dash-kicker">{when}</p>
      <p className="mp-meta">Free tickets taken</p>
      <p className="mp-figure">{used}</p>
      <div className="mp-meter" aria-hidden="true">
        <span style={{ width: `${width}%` }} />
      </div>
      <p className="mp-meter-row">
        <span>
          <strong>{used}</strong> of {allowance} free tickets
        </span>
        <span>+{today} today</span>
      </p>
      <section className="mp-warn mp-alert">
        <h2>Free tickets running out</h2>
        <p>
          {left} left. When they run out, sign-ups stop. Add a pack to keep them open.
        </p>
        <Link className="mp-btn mp-cream-dark" href={packHref}>
          Add a pack
        </Link>
      </section>
      <p className="mp-meta">{FRAME_PACK_LINE}</p>
      <div className="mp-pair">
        <Link className="mp-soft" href={gateHref}>
          Gate staff
        </Link>
        <Link className="mp-soft" href={guestsHref}>
          Guest list
        </Link>
      </div>
    </ManageFrame>
  );
}

export function PayoutChangeScreen({
  label,
  accountName,
  newNumber,
  backHref,
  organiserName,
}: {
  label: string;
  accountName: string;
  newNumber: string;
  backHref: string;
  organiserName: string;
}) {
  return (
    <ManageFrame
      organiserName={organiserName}
      viewHref="/organizer"
      title="Change payout account"
      backHref={backHref}
      pin
      action={
        <DisplayAction
          label="Continue"
          note="Changing the payout account is not turned on. Nothing was sent, and no money moves."
        />
      }
    >
      <p className="mp-kicker">NOW</p>
      <div className="mp-now">{label}</div>
      <p className="mp-label">Network</p>
      <NetworkPicker initial="mtn" />
      <label className="mp-label" htmlFor="new-momo">
        New MoMo number
      </label>
      <input className="mp-field" id="new-momo" name="newNumber" defaultValue={newNumber} inputMode="tel" autoComplete="tel" readOnly={newNumber.length > 0} />
      <p className="mp-meta">Must be registered in the same name as your Ghana Card: {accountName.toUpperCase()}.</p>
      <ul className="mp-rules">
        <li>We&apos;ll ask you to confirm it&apos;s you with a code.</li>
        <li>Payouts pause for 24 hours after a change. We tell your old number on WhatsApp and email you.</li>
      </ul>
      <p className="mp-help">
        Need help? <a href="/help">Help centre</a>
      </p>
    </ManageFrame>
  );
}

export function PayoutChangedScreen({
  networkLabel,
  newMasked,
  changedLabel,
  pendingPesewas,
  oldMasked,
  email,
  backHref,
  organiserName,
}: {
  networkLabel: string;
  newMasked: string;
  changedLabel: string;
  pendingPesewas: number;
  oldMasked: string;
  email: string;
  backHref: string;
  organiserName: string;
}) {
  const oldLine = oldMasked
    ? `We sent a WhatsApp alert to your old number ${oldMasked}${email ? `, and an email to ${email}` : ""}.`
    : "Payouts stay held for 24 hours after an account change. This screen does not send a WhatsApp or an email.";
  return (
    <ManageFrame
      organiserName={organiserName}
      viewHref="/organizer"
      title="Payouts"
      backHref={backHref}
      pin
      action={
        <Link className="mp-btn" href={backHref}>
          Back to Payouts
        </Link>
      }
    >
      <div className="mp-clock" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M12 8v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
      <h2 className="mp-figure" style={{ fontSize: 28 }}>
        Payout account changed
      </h2>
      <p className="mp-meta">
        New payouts go to <strong>{networkLabel} {newMasked}</strong> from <strong>{changedLabel}</strong>. Nothing is paid out for 24 hours, so you can stop it if this wasn&apos;t you.
      </p>
      <div className="mp-card">
        <div className="mp-hold">
          <span>Payouts</span>
          <span className="mp-badge">Held 24 hours</span>
        </div>
        <div className="mp-hold" style={{ marginTop: 10 }}>
          <span>Pending</span>
          <strong>{formatCedis(pendingPesewas)}</strong>
        </div>
      </div>
      <p className="mp-meta">{oldLine}</p>
      <DisplayAction
        tone="danger"
        label="Not you? Freeze payouts"
        note="Freezing payouts is not available from this screen. Nothing was frozen."
      />
      <p className="mp-help">
        Need help? <a href="/help">Help centre</a>
      </p>
    </ManageFrame>
  );
}

export function samplePromoters(): PromoterRow[] {
  return [
    { id: "kofi", name: "Kofi · Instagram", code: "kofi", note: "", opens: 412, tickets: 23, salesPesewas: 575_000 },
    { id: "esi", name: "Esi · campus reps", code: "esi", note: "", opens: 198, tickets: 11, salesPesewas: 275_000 },
    { id: "radio", name: "Radio Gold ad", code: "radiogold", note: "", opens: 96, tickets: 4, salesPesewas: 100_000 },
  ];
}

export { GETTING_IN };
