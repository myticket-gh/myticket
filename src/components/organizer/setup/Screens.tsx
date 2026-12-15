"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";

import { BackButton, OrganiserShell } from "@/components/organizer/frames/Shell";
import { OrganiserLegal } from "@/components/organizer/setup/Legal";
import { formatCedis } from "@/lib/fees/quote";
import {
  buyerPaysPesewas,
  couponCard,
  DATE_NOTES,
  ROLE_ROWS,
  type AgeBand,
  type ArtistDraft,
  type ContactChannel,
  type CouponKind,
  type DayDraft,
  type DaySpan,
  type HostRole,
  type PassDraft,
  type RoleCell,
} from "@/lib/organizer/setup-model";
import "@/styles/organiser-setup.css";

function TicketIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 11v5M12 8h.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M8 6h.01M8 12h.01M8 18h.01M16 6h.01M16 12h.01M16 18h.01" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 20h4l11-11-4-4L4 16v4Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CalIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 3v4M16 3v4M4 10h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ScanIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M7 4H5a1 1 0 0 0-1 1v2M17 4h2a1 1 0 0 1 1 1v2M7 20H5a1 1 0 0 1-1-1v-2M17 20h2a1 1 0 0 0 1-1v-2M4 12h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 10h18M16 14h2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function Notes({ notice, gap }: { notice: string | null; gap: string | null }) {
  if (!notice && !gap) return null;
  return (
    <>
      {notice ? <p className="os-banner" role="status">{notice}</p> : null}
      {gap ? <p className="os-banner">{gap}</p> : null}
    </>
  );
}

function ShellFrame({
  title,
  backHref,
  organiserName,
  viewHref,
  notice,
  gap,
  split,
  children,
  action,
}: {
  title: string;
  backHref: string;
  organiserName: string;
  viewHref: string;
  notice: string | null;
  gap: string | null;
  split?: boolean;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <OrganiserShell organiserName={organiserName} viewHref={viewHref}>
      <div className="os-screen">
        <div className="og-bar">
          <BackButton href={backHref} />
          <h1>{title}</h1>
          <span className="og-done" aria-hidden="true" />
        </div>
        <Notes notice={notice} gap={gap} />
        <div className={split ? "os-split os-body" : "os-body"}>
          <div>{children}</div>
          {split ? (
            <div className="os-desk-dock">
              <div className="os-dock">{action}</div>
            </div>
          ) : null}
        </div>
        {split ? <div className="os-phone-dock">{action}</div> : null}
        <OrganiserLegal />
      </div>
    </OrganiserShell>
  );
}

function Submit({ label, host, live }: { label: string; host?: boolean; live: boolean }) {
  return (
    <button className={host ? "os-btn is-host" : "os-btn"} type={live ? "submit" : "button"} form="os-form">
      {label}
    </button>
  );
}

function Cell({ value }: { value: RoleCell }) {
  if (value === "yes") {
    return (
      <span className="os-yes" aria-label="yes">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M5 12.5 10 17.5 19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  if (value === "no") return <span className="os-no" aria-label="no">–</span>;
  if (value === "Check-in") return <span>Check-<br />in</span>;
  return <span>{value}</span>;
}

export function CouponScreen({
  live,
  eventId,
  backHref,
  organiserName,
  viewHref,
  tierName,
  tierPrice,
  initialCode,
  notice,
  gap,
}: {
  live: boolean;
  eventId: string;
  backHref: string;
  organiserName: string;
  viewHref: string;
  tierName: string;
  tierPrice: number;
  initialCode: string;
  notice: string | null;
  gap: string | null;
}) {
  const [code, setCode] = useState(initialCode);
  const [kind, setKind] = useState<CouponKind>("percent");
  const [value, setValue] = useState(initialCode ? "100" : "");
  const card = couponCard(tierPrice, kind, value);
  return (
    <ShellFrame
      title="New coupon"
      backHref={backHref}
      organiserName={organiserName}
      viewHref={viewHref}
      notice={notice}
      gap={gap}
      split
      action={<Submit label="Create coupon" live={live} />}
    >
      <form id="os-form" action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
        <input type="hidden" name="action" value="coupon" />
        <input type="hidden" name="from" value="setup" />
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="kind" value={kind} />
        <label className="os-label" htmlFor="os-code">Code</label>
        <input id="os-code" className="os-field" name="code" value={code} maxLength={24} autoCapitalize="characters" onChange={(event) => setCode(event.target.value)} />
        <span className="os-label" id="os-discount">Discount</span>
        <div className="os-seg" role="group" aria-labelledby="os-discount">
          <button type="button" aria-pressed={kind === "percent"} onClick={() => setKind("percent")}>% off</button>
          <button type="button" aria-pressed={kind === "fixed"} onClick={() => setKind("fixed")}>GH¢ off</button>
        </div>
        <label className="os-sr" htmlFor="os-value">Discount amount</label>
        <div className="os-field" style={{ marginTop: 8 }}>
          <input id="os-value" name="value" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} />
          <span className="os-suffix">{kind === "percent" ? "% off" : "off"}</span>
        </div>
        <div className="os-card">
          <div className="os-price-row">
            <span className="os-tier">{tierName}</span>
            <span>
              {card.free || card.next !== card.struck ? <s>{card.struck}</s> : null}
              {card.free ? "Free" : card.next}
            </span>
          </div>
        </div>
        <p className="os-callout">
          <TicketIcon />
          <span>100% off makes it a free ticket. It counts toward your 100 free tickets and has no fees.</span>
        </p>
        <p className="os-callout">
          <InfoIcon />
          <span>A discount can&apos;t be more than the ticket price. Co-hosts can make coupons up to 50% off.</span>
        </p>
      </form>
    </ShellFrame>
  );
}

export function RolesScreen({
  backHref,
  organiserName,
  viewHref,
}: {
  backHref: string;
  organiserName: string;
  viewHref: string;
}) {
  return (
    <ShellFrame title="What each role can do" backHref={backHref} organiserName={organiserName} viewHref={viewHref} notice={null} gap={null}>
      <div className="os-roles" role="table">
        <div role="row">
          <span role="columnheader">CAN</span>
          <span role="columnheader">Owner</span>
          <span role="columnheader">Co-host</span>
          <span role="columnheader">Gate</span>
        </div>
        {ROLE_ROWS.map((row) => (
          <div role="row" key={row.label}>
            <span role="cell" className={row.label === "See guest list and check in" ? "os-one-line" : undefined}>{row.label}</span>
            <span role="cell"><Cell value={row.owner} /></span>
            <span role="cell"><Cell value={row.cohost} /></span>
            <span role="cell"><Cell value={row.gate} /></span>
          </div>
        ))}
      </div>
      <p className="os-foot">Everyone on your team sees only each buyer&apos;s name and ticket type.</p>
    </ShellFrame>
  );
}

const AGES: { id: AgeBand; label: string }[] = [
  { id: "all", label: "All ages" },
  { id: "16", label: "16+" },
  { id: "18", label: "18+" },
  { id: "21", label: "21+" },
];

export function LineupScreen({
  live,
  eventId,
  backHref,
  organiserName,
  viewHref,
  artists,
  age,
  dress,
  doors,
  reentry,
  parking,
  access,
  notice,
  gap,
}: {
  live: boolean;
  eventId: string;
  backHref: string;
  organiserName: string;
  viewHref: string;
  artists: ArtistDraft[];
  age: string;
  dress: string;
  doors: string;
  reentry: boolean;
  parking: string;
  access: string;
  notice: string | null;
  gap: string | null;
}) {
  const [rows, setRows] = useState(artists);
  const [band, setBand] = useState(age);
  const [open, setOpen] = useState(reentry);
  return (
    <ShellFrame
      title="Lineup and Good to know"
      backHref={backHref}
      organiserName={organiserName}
      viewHref={viewHref}
      notice={notice}
      gap={gap}
      split
      action={<Submit label="Save" live={live} />}
    >
      <form id="os-form" action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
        <input type="hidden" name="action" value="lineup" />
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="age" value={band} />
        <p className="os-lead">Both show on your event page under the date. Leave anything empty to hide it.</p>
        <h2 className="os-h">Lineup</h2>
        {rows.map((artist, index) => (
          <div className="os-row os-artist" key={`${artist.name}-${index}`}>
            <span className="os-grip" aria-hidden="true"><GripIcon /></span>
            <div className="os-main">
              <input className="os-inline" name="artistName" aria-label={`Artist ${index + 1}`} value={artist.name} onChange={(event) => setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} />
              <input className="os-inline os-sub" name="artistDetail" aria-label={`Artist ${index + 1} detail`} value={artist.detail} onChange={(event) => setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, detail: event.target.value } : row))} />
            </div>
            <button className="os-edit" type="button" aria-label={`Edit ${artist.name || "artist"}`}><PencilIcon /></button>
          </div>
        ))}
        <button className="os-quiet" type="button" onClick={() => setRows((current) => [...current, { name: "", detail: "" }])}>
          <PlusIcon /> Add artist or speaker
        </button>
        <h2 className="os-h">Good to know</h2>
        <span className="os-label" id="os-age">Age</span>
        <div className="os-chips" role="group" aria-labelledby="os-age">
          {AGES.map((item) => (
            <button key={item.id} className="os-chip" type="button" aria-pressed={band === item.id} onClick={() => setBand(item.id)}>{item.label}</button>
          ))}
        </div>
        <label className="os-label" htmlFor="os-dress">Dress code</label>
        <input id="os-dress" className="os-field" name="dress" defaultValue={dress} maxLength={80} />
        <label className="os-label" htmlFor="os-doors">Doors open and last entry</label>
        <input id="os-doors" className="os-field" name="doors" defaultValue={doors} maxLength={80} />
        <label className="os-toggle">
          <span className="os-main">
            <strong>Re-entry allowed</strong>
            <span className="os-sub" style={{ display: "block" }}>Off: guests can&apos;t come back in once they leave</span>
          </span>
          <input type="checkbox" name="reentry" checked={open} onChange={(event) => setOpen(event.target.checked)} aria-label="Re-entry allowed" />
          <span className={open ? "os-switch is-on" : "os-switch"} aria-hidden="true"><i /></span>
        </label>
        <label className="os-label" htmlFor="os-parking">Parking</label>
        <textarea id="os-parking" className="os-field" name="parking" defaultValue={parking} maxLength={160} rows={2} />
        <label className="os-label" htmlFor="os-access">Access</label>
        <textarea id="os-access" className="os-field" name="access" defaultValue={access} maxLength={160} rows={2} />
        <p className="os-foot">The refund line is added for you from the My Ticket refund policy.</p>
      </form>
    </ShellFrame>
  );
}

export function DatesScreen({
  live,
  eventId,
  backHref,
  organiserName,
  viewHref,
  span,
  days,
  passes,
  notice,
  gap,
}: {
  live: boolean;
  eventId: string;
  backHref: string;
  organiserName: string;
  viewHref: string;
  span: DaySpan;
  days: DayDraft[];
  passes: PassDraft[];
  notice: string | null;
  gap: string | null;
}) {
  const [mode, setMode] = useState<DaySpan>(span);
  const [dayRows, setDayRows] = useState(days);
  const [passRows, setPassRows] = useState(passes);
  return (
    <ShellFrame
      title="Dates and passes"
      backHref={backHref}
      organiserName={organiserName}
      viewHref={viewHref}
      notice={notice}
      gap={gap}
      split
      action={<Submit label="Save dates and passes" live={live} />}
    >
      <form id="os-form" action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
        <input type="hidden" name="action" value="event-days" />
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="span" value={mode} />
        <div className="os-seg" role="group" aria-label="How many days">
          <button type="button" aria-pressed={mode === "one"} onClick={() => setMode("one")}>One day</button>
          <button type="button" aria-pressed={mode === "several"} onClick={() => setMode("several")}>Several days</button>
        </div>
        {mode === "one" ? <p className="os-lead">One day uses the start and end on the event.</p> : null}
        {mode === "several" ? (
          <>
            <h2 className="os-h">Days</h2>
            {dayRows.map((day, index) => (
              <div className="os-row" key={`${day.label}-${index}`}>
                <span className="os-ico" aria-hidden="true"><CalIcon /></span>
                <div className="os-main">
                  <input className="os-inline" name="dayLabel" aria-label={`Day ${index + 1}`} value={day.label} onChange={(event) => setDayRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row))} />
                  <input className="os-inline os-sub" name="dayHours" aria-label={`Day ${index + 1} hours`} value={day.hours} onChange={(event) => setDayRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, hours: event.target.value } : row))} />
                </div>
                <button className="os-edit" type="button" aria-label={`Edit ${day.label || "day"}`}><PencilIcon /></button>
              </div>
            ))}
            <button className="os-quiet" type="button" disabled={dayRows.length >= 7} onClick={() => setDayRows((current) => current.length >= 7 ? current : [...current, { label: "", hours: "" }])}>
              <PlusIcon /> Add a day
            </button>
            <p className="os-hint">Up to 7 days in a row. Each day can have its own times.</p>
            <h2 className="os-h">Passes</h2>
            {passRows.map((pass, index) => (
              <div className="os-pass" key={`${pass.name}-${index}`}>
                <div className="os-main">
                  <input className="os-inline" name="passName" aria-label={`Pass ${index + 1}`} value={pass.name} onChange={(event) => setPassRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} />
                  <input className="os-inline os-sub" name="passCover" aria-label={`Pass ${index + 1} cover`} value={pass.cover} onChange={(event) => setPassRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, cover: event.target.value } : row))} />
                  <input type="hidden" name="passPrice" value={(pass.pricePesewas / 100).toFixed(2)} />
                  <input type="hidden" name="passLeft" value={pass.left} />
                </div>
                <div className="os-pass-price">
                  <strong>{formatCedis(pass.pricePesewas)}</strong>
                  <span className="os-sub">buyer pays {formatCedis(buyerPaysPesewas(pass.pricePesewas))}</span>
                </div>
              </div>
            ))}
            <button
              className="os-quiet"
              type="button"
              onClick={() => setPassRows((current) => [...current, { name: "", cover: "", pricePesewas: 0, left: 0 }])}
            >
              <PlusIcon /> Add a pass
            </button>
            <div className="os-note-ok">
              <p><ScanIcon /><span>{DATE_NOTES[0]}</span></p>
              <p><InfoIcon /><span>{DATE_NOTES[1]}</span></p>
              <p><ClockIcon /><span>{DATE_NOTES[2]}</span></p>
              <p><WalletIcon /><span>{DATE_NOTES[3]}</span></p>
            </div>
          </>
        ) : null}
      </form>
    </ShellFrame>
  );
}

function useDialog(closeHref: string) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement;
    node?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") window.location.assign(closeHref);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [closeHref]);
  return { ref, titleId };
}

export function GuestSheet({
  live,
  eventId,
  closeHref,
  name,
  channel,
  contact,
}: {
  live: boolean;
  eventId: string;
  closeHref: string;
  name: string;
  channel: ContactChannel;
  contact: string;
}) {
  const { ref, titleId } = useDialog(closeHref);
  const [mode, setMode] = useState<ContactChannel>(channel);
  const [guest, setGuest] = useState(name);
  const [value, setValue] = useState(contact);
  return (
    <div className="os-overlay">
      <Link className="os-scrim" href={closeHref} aria-label="Close" tabIndex={-1} />
      <div className="os-sheet is-guest" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={ref}>
        <div className="os-grab" />
        <div className="os-sheet-h">
          <div>
            <h2 id={titleId}>Add a guest-list ticket</h2>
            <p className="os-sub">Free · sent by email or WhatsApp</p>
          </div>
          <Link className="og-icon" href={closeHref} aria-label="Close"><CloseIcon /></Link>
        </div>
        <form id="os-guest" action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
          <input type="hidden" name="action" value="guest-list" />
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="channel" value={mode} />
          <label className="os-label" htmlFor="os-guest-name">Guest name</label>
          <input id="os-guest-name" className="os-field" name="name" value={guest} maxLength={80} onChange={(event) => setGuest(event.target.value)} />
          <div className="os-seg" role="group" aria-label="How to send" style={{ marginTop: 12 }}>
            <button type="button" aria-pressed={mode === "email"} onClick={() => setMode("email")}>Email</button>
            <button type="button" aria-pressed={mode === "phone"} onClick={() => setMode("phone")}>Phone</button>
          </div>
          <label className="os-sr" htmlFor="os-guest-contact">{mode === "phone" ? "Phone" : "Email"}</label>
          <div className="os-field" style={{ marginTop: 8 }}>
            {mode === "phone" ? <span className="os-pre">🇬🇭 +233</span> : null}
            <input id="os-guest-contact" name="contact" inputMode={mode === "phone" ? "tel" : "email"} value={value} onChange={(event) => setValue(event.target.value)} />
          </div>
          <p className="os-callout">
            <TicketIcon />
            <span>Counts toward your 100 free tickets. No booking fee or payment fee.</span>
          </p>
          <div className="os-sheet-foot">
            <button className="os-btn" type={live ? "submit" : "button"}>Add guest and send ticket</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function HostSheet({
  live,
  eventId,
  closeHref,
  channel,
  contact,
  role,
}: {
  live: boolean;
  eventId: string;
  closeHref: string;
  channel: ContactChannel;
  contact: string;
  role: HostRole;
}) {
  const { ref, titleId } = useDialog(closeHref);
  const [mode, setMode] = useState<ContactChannel>(channel);
  const [picked, setPicked] = useState<HostRole>(role);
  const [value, setValue] = useState(contact);
  return (
    <div className="os-overlay">
      <Link className="os-scrim" href={closeHref} aria-label="Close" tabIndex={-1} />
      <div className="os-sheet is-host" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={ref}>
        <div className="os-grab" />
        <div className="os-sheet-top">
          <h2 id={titleId}>Add a person</h2>
          <Link className="og-icon" href={closeHref} aria-label="Close"><CloseIcon /></Link>
        </div>
        <form action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
          <input type="hidden" name="action" value="host-invite" />
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="channel" value={mode} />
          <input type="hidden" name="role" value={picked} />
          <div className="os-seg" role="group" aria-label="How to invite">
            <button type="button" aria-pressed={mode === "email"} onClick={() => setMode("email")}>Email</button>
            <button type="button" aria-pressed={mode === "phone"} onClick={() => setMode("phone")}>Phone</button>
          </div>
          <label className="os-sr" htmlFor="os-host-contact">{mode === "phone" ? "Phone" : "Email"}</label>
          <div className="os-field is-strong" style={{ marginTop: 12 }}>
            {mode === "phone" ? (
              <>
                <span className="os-pre">🇬🇭 +233</span>
                <span className="os-rule" />
              </>
            ) : null}
            <input id="os-host-contact" name="contact" inputMode={mode === "phone" ? "tel" : "email"} value={value} onChange={(event) => setValue(event.target.value)} />
          </div>
          <h3 className="os-role">Role</h3>
          <button className={picked === "cohost" ? "os-choice is-on" : "os-choice"} type="button" onClick={() => setPicked("cohost")}>
            <span className="os-radio" />
            <span className="os-main">
              <strong>Co-host</strong>
              <span className="os-sub" style={{ display: "block" }}>Edit event, guests, coupons up to 50%</span>
            </span>
          </button>
          <button className={picked === "gate" ? "os-choice is-on" : "os-choice"} type="button" onClick={() => setPicked("gate")}>
            <span className="os-radio" />
            <span className="os-main">
              <strong>Gate scanner</strong>
              <span className="os-sub" style={{ display: "block" }}>Scan tickets only, at every gate</span>
            </span>
          </button>
          <p className="os-foot">They get a personal link by WhatsApp or email, then a 6-digit code to open the scanner on one phone.</p>
          <div className="os-sheet-foot">
            <button className="os-btn is-host" type={live ? "submit" : "button"}>Send invite</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function HostsScreen({
  eventId,
  backHref,
  rolesHref,
  organiserName,
  viewHref,
  people,
  sheet,
  closeHref,
  notice,
  gap,
  live,
}: {
  eventId: string;
  backHref: string;
  rolesHref: string;
  organiserName: string;
  viewHref: string;
  people: { name: string; meta: string; badge: string; tone: "owner" | "cohost" | "gate" }[];
  sheet: { channel: ContactChannel; contact: string; role: HostRole } | null;
  closeHref: string;
  notice: string | null;
  gap: string | null;
  live: boolean;
}) {
  return (
    <>
      <OrganiserShell organiserName={organiserName} viewHref={viewHref}>
        <div className={sheet ? "os-screen is-sheet" : "os-screen"}>
          <div className="og-bar">
            <BackButton href={backHref} />
            <h1>Hosts and gate staff</h1>
            <span className="og-done" aria-hidden="true" />
          </div>
          <Notes notice={notice} gap={gap} />
          <div className="os-host-list">
            {people.map((person) => (
              <div className="os-person" key={`${person.name}-${person.meta}`}>
                <span className={person.tone === "owner" ? "os-avatar is-owner" : "os-avatar"}>{person.name.slice(0, 1)}</span>
                <span className="os-main">
                  <strong>{person.name}</strong>
                  <span className="os-sub">{person.meta}</span>
                </span>
                <span className={person.tone === "owner" ? "og-badge os-badge-owner" : person.tone === "cohost" ? "og-badge og-badge-in" : "og-badge og-badge-hidden"}>{person.badge}</span>
              </div>
            ))}
            {sheet ? null : (
              <p className="os-card">
                <strong>What each role can do</strong>
                <span className="os-sub" style={{ display: "block", marginTop: 6 }}>
                  Co-host: edit event details, manage guests, make coupons up to 50% off. Can&apos;t change ticket prices, visibility or WhatsApp sales, move the date, cancel, buy Featured or touch payouts. <Link href={rolesHref}>See details</Link>
                  <br />
                  Gate scanner: scan tickets and check guests in. Nothing else.
                </span>
              </p>
            )}
            {live && !sheet ? (
              <Link className="os-quiet" href={`/organizer/events/${eventId}/hosts?add=1`}>
                <PlusIcon /> Add a person
              </Link>
            ) : null}
          </div>
          <OrganiserLegal />
        </div>
      </OrganiserShell>
      {sheet ? (
        <HostSheet live={live} eventId={eventId} closeHref={closeHref} channel={sheet.channel} contact={sheet.contact} role={sheet.role} />
      ) : null}
    </>
  );
}
