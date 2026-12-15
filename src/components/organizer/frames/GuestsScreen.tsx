"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import {
  checkedInCsv,
  filterGuests,
  formatBought,
  formatClock,
  guestCounts,
  guestMatches,
  guestMeta,
  sortGuests,
  type GuestFilter,
  type GuestSort,
  type OrganiserGuest,
} from "@/lib/organizer/frame-model";

import { OrganiserLegal } from "@/components/organizer/setup/Legal";

import { BackButton, CloseButton, OrganiserShell, SearchIcon } from "./Shell";

const FILTERS: { id: GuestFilter; label: string }[] = [
  { id: "going", label: "Going" },
  { id: "in", label: "Checked in" },
  { id: "out", label: "Not going" },
];

export function GuestsScreen({
  live,
  eventId,
  backHref,
  publicHref,
  organiserName,
  guests,
  initialQuery,
  start,
  frameList,
  countOverride,
  csvHref,
  notice,
  gap,
  addHref,
  sheetOpen,
}: {
  live: boolean;
  eventId: string;
  backHref: string;
  publicHref: string;
  organiserName: string;
  guests: OrganiserGuest[];
  initialQuery: string;
  start: "list" | "download" | "detail";
  frameList: boolean;
  countOverride: { going: number; checkedIn: number; notGoing: number; shown: number } | null;
  csvHref: string;
  notice: string | null;
  gap: string | null;
  addHref?: string;
  sheetOpen?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<GuestFilter>("going");
  const [sort, setSort] = useState<GuestSort>("newest");
  const [download, setDownload] = useState(start === "download");
  const [detailId, setDetailId] = useState<string | null>(start === "detail" ? (guests[0]?.id ?? null) : null);
  const [held, setHeld] = useState(guests);
  const detail = held.find((guest) => guest.id === detailId) ?? null;
  const visible = useMemo(() => {
    const matched = held.filter((guest) => guestMatches(guest, query));
    return sortGuests(filterGuests(matched, filter, frameList), sort);
  }, [held, query, filter, frameList, sort]);
  const counts = guestCounts(held);
  const going = countOverride?.going ?? counts.going;
  const checked = countOverride?.checkedIn ?? counts.checkedIn;
  const absent = countOverride?.notGoing ?? counts.notGoing;
  const shown = countOverride && filter === "going" && !query ? countOverride.shown : visible.length;
  const example = detail ?? held.find((guest) => guest.checkedInAt) ?? held[0];

  function mark(guest: OrganiserGuest, kind: "in" | "out") {
    if (!live) {
      setHeld((current) =>
        current.map((item) => {
          if (item.id !== guest.id) return item;
          if (kind === "out") {
            if (item.pricePesewas > 0) return item;
            return { ...item, notGoing: true, checkedInAt: undefined };
          }
          return { ...item, checkedInAt: new Date().toISOString(), notGoing: false };
        }),
      );
    }
  }

  return (
    <OrganiserShell organiserName={organiserName} viewHref={publicHref}>
      <div className="og-stage" inert={download || detail || sheetOpen ? true : undefined}>
        {addHref ? <span className="os-setup" hidden /> : null}
        <div className="og-bar">
          <BackButton href={backHref} />
          <h1>Guests</h1>
          {detail ? (
            <span className="og-done" aria-hidden="true" />
          ) : (
            <div className="og-actions">
              {addHref ? (
                <Link className="og-icon" href={addHref} aria-label="Add a guest-list ticket">
                  <PlusIcon />
                </Link>
              ) : (
                <button className="og-icon" type="button" aria-label="Add a guest" title="Adding guest-list tickets is not in this batch">
                  <PlusIcon />
                </button>
              )}
              <button className="og-icon" type="button" aria-label="Scan tickets">
                <ScanIcon />
              </button>
              <button className="og-icon" type="button" aria-label="Download guest list" onClick={() => setDownload(true)}>
                <DownIcon />
              </button>
            </div>
          )}
        </div>
        {live ? (
          <form className="og-search" action={`/organizer/events/${eventId}/guests`} method="get">
            <SearchIcon />
            <input name="q" defaultValue={initialQuery} placeholder="Search name or code" aria-label="Search name or code" onChange={(event) => setQuery(event.target.value)} />
          </form>
        ) : (
          <div className="og-search">
            <SearchIcon />
            <input value={query} placeholder="Search name or code" aria-label="Search name or code" onChange={(event) => setQuery(event.target.value)} />
          </div>
        )}
        {notice ? (
          <p className="og-status" role="status">
            {notice}
          </p>
        ) : null}
        {gap ? <p className="og-gap">{gap}</p> : null}
        <div className="og-tabs" role="tablist" aria-label="Guest status">
          {FILTERS.map((item) => {
            const count = item.id === "going" ? going : item.id === "in" ? checked : absent;
            const on = filter === item.id;
            return (
              <button key={item.id} className={on ? "og-tab is-on" : "og-tab"} type="button" role="tab" aria-selected={on} onClick={() => setFilter(item.id)}>
                {item.label} · {count}
              </button>
            );
          })}
        </div>
        <div className="og-sort">
          <label>
            Sort:
            <select value={sort} aria-label="Sort" onChange={(event) => setSort(event.target.value as GuestSort)}>
              <option value="newest">Newest first</option>
              <option value="name">Name</option>
              <option value="checked">Checked in</option>
            </select>
          </label>
          <span>{shown} guests</span>
        </div>
        <ul className="og-list">
          {visible.map((guest) => (
            <li key={guest.id}>
              <GuestRow live={live} eventId={eventId} guest={guest} onOpen={() => setDetailId(guest.id)} onMark={mark} />
            </li>
          ))}
        </ul>
        {visible.length === 0 ? <p className="og-gap">No guests in this view.</p> : null}
        <p className="og-note">
          Use … on a guest for Check in, Not going and details
          <span className="og-phone-only"> (on a phone you can also swipe left)</span>. Not going is for free tickets and frees the spot for the
          waitlist. Paid tickets aren&apos;t refunded for a change of mind; the buyer can transfer theirs.
        </p>
        {addHref ? <OrganiserLegal /> : null}
      </div>
      {download && example ? (
        <DownloadDialog
          count={countOverride?.shown ?? held.length}
          name={example.name}
          tier={example.tierName}
          checked={example.checkedInAt ? checkedInCsv(example) : "No"}
          csvHref={csvHref}
          onClose={() => setDownload(false)}
          literal={countOverride != null}
        />
      ) : null}
      {detail ? (
        <DetailSheet live={live} eventId={eventId} guest={detail} onClose={() => setDetailId(null)} onMark={mark} notice={notice} />
      ) : null}
    </OrganiserShell>
  );
}

function GuestRow({
  live,
  eventId,
  guest,
  onOpen,
  onMark,
}: {
  live: boolean;
  eventId: string;
  guest: OrganiserGuest;
  onOpen: () => void;
  onMark: (guest: OrganiserGuest, kind: "in" | "out") => void;
}) {
  const [swipe, setSwipe] = useState<"in" | "out" | null>(null);
  return (
    <article
      className="og-guest"
      onTouchStart={(event) => {
        const x = event.changedTouches[0]?.clientX ?? 0;
        event.currentTarget.dataset.x = String(x);
      }}
      onTouchEnd={(event) => {
        const start = Number(event.currentTarget.dataset.x ?? "0");
        const end = event.changedTouches[0]?.clientX ?? start;
        if (start - end > 48) setSwipe(guest.pricePesewas === 0 ? "out" : "in");
      }}
    >
      <span className={`og-avatar og-avatar-${guest.tone ?? "sand"}`} aria-hidden="true">
        {guest.name.slice(0, 1).toUpperCase()}
      </span>
      <button className="og-guest-copy" type="button" onClick={onOpen}>
        <strong>{guest.name}</strong>
        <span className="og-meta">{guestMeta(guest)}</span>
      </button>
      {swipe === "out" && guest.pricePesewas === 0 ? (
        <Action live={live} eventId={eventId} guest={guest} kind="not-going" label="Not going" className="og-quiet" onMark={onMark} />
      ) : guest.notGoing ? (
        <span className="og-badge og-badge-ended">Not going</span>
      ) : guest.checkedInAt ? (
        <span className="og-badge og-badge-in">✓ In {formatClock(guest.checkedInAt)}</span>
      ) : swipe === "in" || !guest.checkedInAt ? (
        <Action live={live} eventId={eventId} guest={guest} kind="check-in" label="Check in" className="og-check" onMark={onMark} />
      ) : null}
      <details className="og-more">
        <summary aria-label={`Actions for ${guest.name}`}>···</summary>
        <div className="og-menu">
          <Action live={live} eventId={eventId} guest={guest} kind="check-in" label="Check in" className="" onMark={onMark} />
          <Action live={live} eventId={eventId} guest={guest} kind="not-going" label="Not going" className="" onMark={onMark} />
          <button type="button" onClick={onOpen}>
            Details
          </button>
        </div>
      </details>
    </article>
  );
}

function Action({
  live,
  eventId,
  guest,
  kind,
  label,
  className,
  onMark,
}: {
  live: boolean;
  eventId: string;
  guest: OrganiserGuest;
  kind: "check-in" | "not-going";
  label: string;
  className: string;
  onMark: (guest: OrganiserGuest, kind: "in" | "out") => void;
}) {
  if (!live) {
    return (
      <button
        className={className || undefined}
        type="button"
        onClick={() => onMark(guest, kind === "check-in" ? "in" : "out")}
      >
        {label}
      </button>
    );
  }
  return (
    <form action="/api/organizer" method="post">
      <input type="hidden" name="action" value={kind} />
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="guestId" value={guest.id} />
      <input type="hidden" name="ticketIds" value={guest.ticketIds.join(",")} />
      <button className={className || undefined} type="submit">
        {label}
      </button>
    </form>
  );
}

function DownloadDialog({
  count,
  name,
  tier,
  checked,
  csvHref,
  onClose,
  literal,
}: {
  count: number;
  name: string;
  tier: string;
  checked: string;
  csvHref: string;
  onClose: () => void;
  literal: boolean;
}) {
  const shownName = literal ? "Efua Owusu" : name;
  const shownTier = literal ? "General Admission" : tier;
  const shownChecked = literal ? "Yes, 7:42 PM" : checked;
  const shownCount = literal ? 92 : count;
  return (
    <>
      <button className="og-scrim" type="button" aria-label="Close download" onClick={onClose} />
      <section className="og-dialog" role="dialog" aria-modal="true" aria-labelledby="og-csv-title">
        <div className="og-grab" />
        <div className="og-dialog-head">
          <div>
            <h2 id="og-csv-title">Download guest list</h2>
            <p className="og-file">CSV file · {shownCount} guests</p>
          </div>
          <CloseButton onClick={onClose} />
        </div>
        <p className="og-file">The file has three columns:</p>
        <dl className="og-columns">
          <div>
            <dt>Name</dt>
            <dd>{shownName}</dd>
          </div>
          <div>
            <dt>Ticket type</dt>
            <dd>{shownTier}</dd>
          </div>
          <div>
            <dt>Checked in</dt>
            <dd>{shownChecked}</dd>
          </div>
        </dl>
        <p className="og-lock">
          <span aria-hidden="true">⛨</span>
          <span>No phone numbers, emails or backup codes. Buyers&apos; contact details stay with My Ticket.</span>
        </p>
        <a className="og-save" href={csvHref}>
          Download CSV
        </a>
      </section>
    </>
  );
}

function DetailSheet({
  live,
  eventId,
  guest,
  onClose,
  onMark,
  notice,
}: {
  live: boolean;
  eventId: string;
  guest: OrganiserGuest;
  onClose: () => void;
  onMark: (guest: OrganiserGuest, kind: "in" | "out") => void;
  notice: string | null;
}) {
  const bought = `${formatBought(guest.boughtAt)}${guest.payLabel ? ` · ${guest.payLabel}` : ""}`;
  return (
    <>
      <button className="og-scrim" type="button" aria-label="Close guest" onClick={onClose} />
      <section className="og-sheet og-sheet-guest" role="dialog" aria-modal="true" aria-labelledby="og-guest-title">
        <div className="og-grab" />
        <div className="og-who">
          <span className={`og-avatar og-avatar-${guest.tone ?? "sand"}`} aria-hidden="true">
            {guest.name.slice(0, 1).toUpperCase()}
          </span>
          <h2 id="og-guest-title">{guest.name}</h2>
        </div>
        <div className="og-detail-card">
          <div>
            <span>Tickets</span>
            <strong>
              {guest.count} × {guest.tierName}
            </strong>
          </div>
          <div>
            <span>Bought</span>
            <strong>{bought}</strong>
          </div>
        </div>
        <p className="og-hint">
          <span aria-hidden="true">ⓘ</span>
          <span>Use manual check-in when a phone is dead. Ask for the name on the ticket.</span>
        </p>
        <div className="og-detail-actions">
          <Action
            live={live}
            eventId={eventId}
            guest={guest}
            kind="check-in"
            label={`✓ Check in ${guest.count} ${guest.count === 1 ? "guest" : "guests"}`}
            className="og-save"
            onMark={onMark}
          />
          <Action live={live} eventId={eventId} guest={guest} kind="not-going" label="Mark as not going" className="og-danger" onMark={onMark} />
        </div>
        {notice ? (
          <p className="og-status" role="status">
            {notice}
          </p>
        ) : null}
      </section>
    </>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ScanIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M19 12l-7 7-7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
