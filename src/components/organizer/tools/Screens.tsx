"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

import { BackButton, OrganiserShell } from "@/components/organizer/frames/Shell";
import { PACK_FACE_PESEWAS } from "@/lib/checkout/packs";
import { formatCedis, grossUpPaymentFee } from "@/lib/fees/quote";
import { buyerPaysPesewas, couponCard } from "@/lib/organizer/setup-model";
import type { CouponListItem, TeamPerson } from "@/lib/organizer/tools-model";
import "@/styles/organiser-tools.css";

const FREE_PACKS = [50, 100, 150, 250].map((size) => ({
  size,
  facePesewas: PACK_FACE_PESEWAS[size],
  pricePesewas: grossUpPaymentFee(PACK_FACE_PESEWAS[size]),
}));

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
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

function CalIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 3v4M16 3v4M4 10h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="10" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M5 12.5 10 17.5 19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M5 18.5 4 21l3.2-1.4A8.5 8.5 0 1 0 5 18.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9.6 9.4a2.4 2.4 0 1 1 3.3 2.2c-.7.4-1.1.8-1.1 1.6M12 16.4h.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function BanIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="m7.5 7.5 9 9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M5 7h14M10 7V5h4v2M8 7v12h8V7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 16V6a2 2 0 0 1 2-2h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function MusicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="7" cy="18" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17" cy="16" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function PartyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ChurchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M12 3v4M10 5h4M5 21V11l7-4 7 4v10H5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function ConfIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <rect x="4" y="6" width="16" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 10h8M8 14h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const CATEGORY_ICONS: Record<string, ReactNode> = {
  Music: <MusicIcon />,
  Party: <PartyIcon />,
  Church: <ChurchIcon />,
  Conference: <ConfIcon />,
};

function ToolsLegal() {
  return (
    <footer className="ot-legal">
      <span>© 2026 My Ticket</span>
      <nav aria-label="Footer">
        <a href="/help">Help centre</a>
        <a href="/terms">Terms</a>
        <a href="/privacy">Privacy</a>
        <a href="/contact">Contact us</a>
      </nav>
    </footer>
  );
}

function Frame({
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
      <div className="ot-screen">{children}</div>
    </OrganiserShell>
  );
}

function Dock({ children, pay }: { children: ReactNode; pay?: ReactNode }) {
  return (
    <>
      <div className="ot-desk-dock">
        <div className="ot-dock">
          {pay}
          {children}
        </div>
      </div>
      <div className="ot-phone-dock">
        {pay}
        {children}
      </div>
    </>
  );
}

export type CreateEventDraft = {
  id: string;
  title: string;
  venue: string;
  description: string;
  visibility: "public" | "private";
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  tierId: string | null;
  tierName: string;
  quantity: number;
  priceCedis: string;
  status: string;
};

const CITY_NAMES = ["Accra", "Kumasi", "Tema", "Takoradi"];

function cityFromVenue(venue: string): string {
  const found = CITY_NAMES.find((name) => venue.toLowerCase().includes(name.toLowerCase()));
  return found ?? "Accra";
}

/** Copies the visible date and time inputs into the hidden starts/ends fields the server reads. */
function syncWhen(form: HTMLFormElement) {
  const value = (name: string) => {
    const field = form.elements.namedItem(name);
    return field instanceof HTMLInputElement ? field.value : "";
  };
  const starts = form.elements.namedItem("starts");
  const ends = form.elements.namedItem("ends");
  const startDate = value("startDate");
  const startTime = value("startTime") || "00:00";
  const endDate = value("endDate") || startDate;
  const endTime = value("endTime") || startTime;
  if (starts instanceof HTMLInputElement && startDate) starts.value = `${startDate}T${startTime}`;
  if (ends instanceof HTMLInputElement && endDate) ends.value = `${endDate}T${endTime}`;
}

export function CreateEventScreen({
  live,
  organiserName,
  viewHref,
  notice,
  freeHref,
  datesHref,
  draft,
}: {
  live: boolean;
  organiserName: string;
  viewHref: string;
  notice: string | null;
  freeHref: string;
  datesHref: string;
  draft?: CreateEventDraft | null;
}) {
  const editing = Boolean(draft);
  const [paid, setPaid] = useState(true);
  const [city, setCity] = useState(draft ? cityFromVenue(draft.venue) : "Accra");
  const [venue, setVenue] = useState(draft ? draft.venue : live ? "Pavilion, Accra" : "Skybar 25, Cantonments");
  const [category, setCategory] = useState("Music");
  const description = draft
    ? draft.description
    : live
      ? "An evening listening session."
      : "Golden-hour sets from DJ Kwame Boateng and friends on Accra's highest rooftop.";
  const startDate = draft?.startDate || "2027-03-20";
  const startTime = draft?.startTime || "19:00";
  const endDate = draft?.endDate || "2027-03-20";
  const endTime = draft?.endTime || "23:00";
  const closeHref = draft ? `/organizer/events/${draft.id}` : "/organizer";
  const venueText = venue.trim();
  const mapQuery = [venueText, venueText.toLowerCase().includes(city.toLowerCase()) ? "" : city, "Ghana"]
    .filter(Boolean)
    .join(", ");
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top is-create">
        <Link className="og-icon" href={closeHref} aria-label="Close">
          <CloseIcon />
        </Link>
        <span />
        <button className="ot-save" type={live ? "submit" : "button"} form="ot-create">
          Save draft
        </button>
      </div>
      {notice ? <p className="ot-banner" role="status">{notice}</p> : null}
      <div className="ot-split ot-body">
        <form
          id="ot-create"
          action={live ? "/api/organizer" : undefined}
          method="post"
          onSubmit={
            live
              ? (event) => syncWhen(event.currentTarget)
              : (event) => event.preventDefault()
          }
        >
          <input type="hidden" name="action" value={draft ? "event-update" : "event"} />
          {draft ? <input type="hidden" name="eventId" value={draft.id} /> : null}
          {draft?.tierId ? <input type="hidden" name="tierId" value={draft.tierId} /> : null}
          <input type="hidden" name="visibility" value={draft?.visibility ?? "public"} />
          <input type="hidden" name="admits" value="1" />
          <h1 className="ot-h">{editing ? "Edit event" : "New event"}</h1>
          <div className="ot-hero">
            <div className="ot-poster" aria-hidden="true"><span>SUN<br />SET</span></div>
            <div className="ot-hero-main">
              <label className="ot-label" htmlFor="ot-title">Event name</label>
              <input id="ot-title" className="ot-field" name="title" required maxLength={80} defaultValue={draft ? draft.title : live ? "Listening night" : "Accra Sunset Sessions"} />
              <span className="ot-change">Change poster</span>
            </div>
          </div>
          <h2 className="ot-sec">When</h2>
          <div className="ot-when">
            <div className="ot-when-row">
              <span className="ot-dot" />
              <strong>Starts</strong>
              <label className="ot-field ot-date">
                <CalIcon />
                <input name="startDate" type={live ? "date" : "text"} defaultValue={live ? startDate : "Sat 19 Dec"} aria-label="Start date" />
              </label>
              <label className="ot-field ot-time">
                <input name="startTime" type={live ? "time" : "text"} defaultValue={live ? startTime : "4:00 PM"} aria-label="Start time" />
              </label>
            </div>
            <div className="ot-stem" />
            <div className="ot-when-row">
              <span className="ot-dot is-end" />
              <strong>Ends</strong>
              <label className="ot-field ot-date is-focus">
                <CalIcon />
                <input name="endDate" type={live ? "date" : "text"} defaultValue={live ? endDate : "Sun 20 Dec"} aria-label="End date" />
              </label>
              <label className="ot-field ot-time is-focus">
                <input name="endTime" type={live ? "time" : "text"} defaultValue={live ? endTime : "1:00 AM"} aria-label="End time" />
              </label>
            </div>
            <div className="ot-when-foot">
              <span className="ot-ok"><CheckIcon /> Lasts 9 hours · ends next day</span>
              <Link className="ot-pill" href={datesHref}>Runs over several days?</Link>
              <span className="ot-meta" style={{ margin: 0 }}>Ghana time (GMT)</span>
            </div>
          </div>
          <input type="hidden" name="starts" value={live ? `${startDate}T${startTime}` : "2026-12-19T16:00"} />
          <input type="hidden" name="ends" value={live ? `${endDate}T${endTime}` : "2026-12-20T01:00"} />
          <h2 className="ot-sec">Where</h2>
          <label className="ot-field">
            <PinIcon />
            <input
              name="venue"
              required
              maxLength={80}
              value={venue}
              onChange={(event) => setVenue(event.target.value)}
              aria-label="Venue"
            />
          </label>
          {live && venue.trim() ? (
            <div className="ot-map" aria-live="polite">
              <iframe
                className="ot-map-frame"
                title={`Map preview for ${mapQuery}`}
                src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              <p className="ot-map-caption">
                <PinIcon />
                <span>{mapQuery}</span>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in Maps
                </a>
              </p>
            </div>
          ) : null}
          <div className="ot-chips ot-city-chips" style={{ marginTop: 10 }} role="group" aria-label="City">
            {["Accra", "Kumasi", "Tema", "Takoradi"].map((item) => (
              <button key={item} className="ot-chip" type="button" aria-pressed={city === item} onClick={() => setCity(item)}>{item}</button>
            ))}
          </div>
          <h2 className="ot-sec">Category</h2>
          <div className="ot-chips" role="group" aria-label="Category">
            {["Music", "Party", "Church", "Conference", "Comedy", "Sports"].map((item) => (
              <button key={item} className="ot-chip" type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>
                {CATEGORY_ICONS[item] ?? null}
                {item}
              </button>
            ))}
          </div>
          <h2 className="ot-sec" style={{ display: "flex", justifyContent: "space-between" }}>
            Description <span className="ot-meta" style={{ margin: 0 }}>Shown on your event page</span>
          </h2>
          <div className="ot-rte">
            <div className="ot-tb" aria-hidden="true">
              <span className="is-on">B</span>
              <span>I</span>
              <span>H</span>
              <span>≡</span>
              <span>↗</span>
              <span style={{ marginLeft: "auto" }}>▣</span>
            </div>
            {live ? (
              <textarea className="ot-field" name="description" rows={4} maxLength={400} defaultValue={description} aria-label="Description" style={{ borderRadius: 0, boxShadow: "none" }} />
            ) : (
              <div className="ot-tx">
                Golden-hour sets from <b>DJ Kwame Boateng</b> and friends on Accra&apos;s highest rooftop.
                <ul>
                  <li>Gates open 3:30 PM, music till 1 AM</li>
                  <li>18+ · Smart casual · No re-entry</li>
                  <li>Food and drinks on sale (MoMo accepted)</li>
                </ul>
              </div>
            )}
          </div>
          {live ? null : <input type="hidden" name="description" value={description} />}
          <div className="ot-count"><span>Bold, lists and links. No pasted styles.</span><span>{live ? "28 / 5,000" : "212 / 5,000"}</span></div>
          <h2 className="ot-sec">Tickets</h2>
          <div className="ot-seg is-c1" role="group" aria-label="Tickets">
            <button type="button" aria-pressed={paid} onClick={() => setPaid(true)}>Paid</button>
            <Link className="ot-chip" href={freeHref} style={{ flex: 1, justifyContent: "center", background: "transparent" }}>Free</Link>
          </div>
          {live ? (
            <div className="ot-card ot-tier">
              <div className="ot-main">
                <input className="ot-field" name="tier" required defaultValue={draft ? draft.tierName : "General"} aria-label="Ticket name" />
                <span className="ot-sub">
                  <input className="ot-qty" name="quantity" inputMode="numeric" required defaultValue={draft ? String(draft.quantity) : "50"} aria-label="Quantity" /> tickets
                </span>
              </div>
              <label>
                <span className="ot-sr">Price in cedis</span>
                <input className="ot-field" name="price" inputMode="decimal" required defaultValue={draft ? draft.priceCedis : "100"} aria-describedby="price-hint" style={{ width: 110 }} />
              </label>
            </div>
          ) : (
            <>
              <div className="ot-card ot-tier">
                <div className="ot-main">
                  <strong>General Admission</strong>
                  <span className="ot-sub">150 tickets</span>
                </div>
                <span className="ot-price">GH¢ 250.00</span>
                <ChevronIcon />
              </div>
              <div className="ot-card ot-tier">
                <div className="ot-main">
                  <strong>Crew of 4</strong>
                  <span className="ot-sub">15 crews · 4 GA each</span>
                </div>
                <span className="ot-price">GH¢ 900.00</span>
                <ChevronIcon />
              </div>
            </>
          )}
          {live ? <p id="price-hint" className="ot-help">Use 0 for a free ticket. Guests see the all-in price, including fees.</p> : null}
          <button className="ot-add" type="button"><PlusIcon /> Add a ticket type</button>
          <div className="ot-note-ok">
            <b>Buyers see {live ? formatCedis(buyerPaysPesewas(10000)) : "GH¢ 271.80"} all-in.</b> You get the full {live ? "GH¢ 100.00" : "GH¢ 250.00"} per ticket.
          </div>
        </form>
        <Dock>
          <button className="ot-btn is-publish" type={live ? "submit" : "button"} form="ot-create">{draft ? (draft.status === "draft" ? "Save and review" : "Save changes") : "Publish and get link"}</button>
        </Dock>
      </div>
      <ToolsLegal />
    </Frame>
  );
}

export function FreeTicketsScreen({
  live,
  organiserName,
  viewHref,
  eventTitle,
  backHref,
  notice,
}: {
  live: boolean;
  organiserName: string;
  viewHref: string;
  eventTitle: string;
  backHref: string;
  notice: string | null;
}) {
  const [guests, setGuests] = useState("250");
  const [pack, setPack] = useState(150);
  const [whatsapp, setWhatsapp] = useState(false);
  const extra = Math.max(0, Number(guests) - 100);
  const quote = FREE_PACKS.find((item) => item.size === pack) ?? FREE_PACKS[2];
  const face = formatCedis(quote.facePesewas);
  const pay = `Pay ${face} with MoMo`;
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top">
        <BackButton href={backHref} />
        <p className="ot-minute">{eventTitle}</p>
        <span />
      </div>
      {notice ? <p className="ot-banner" role="status">{notice}</p> : null}
      <div className="ot-split ot-body">
        <form id="ot-free" action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
          <input type="hidden" name="action" value="event" />
          <input type="hidden" name="visibility" value="public" />
          <input type="hidden" name="price" value="0" />
          <input type="hidden" name="admits" value="1" />
          <input type="hidden" name="tier" value="Free" />
          <input type="hidden" name="title" value={eventTitle} />
          <input type="hidden" name="venue" value="Accra" />
          <input type="hidden" name="starts" value="2027-03-20T19:00" />
          <input type="hidden" name="ends" value="2027-03-20T23:00" />
          <input type="hidden" name="description" value="Free tickets" />
          <input type="hidden" name="quantity" value={guests} />
          <h1 className="ot-h">Free tickets</h1>
          <div className="ot-seg" style={{ marginTop: 12 }} role="group" aria-label="Tickets">
            <Link className="ot-chip" href={backHref} style={{ flex: 1, justifyContent: "center", background: "transparent" }}>Paid</Link>
            <button type="button" aria-pressed="true">Free</button>
          </div>
          <label className="ot-label" htmlFor="ot-guests">How many guests?</label>
          <div className="ot-field">
            <input id="ot-guests" inputMode="numeric" value={guests} onChange={(event) => setGuests(event.target.value)} />
            <span className="ot-meta" style={{ margin: 0 }}>guests</span>
          </div>
          <div className="ot-card">
            <div className="ot-coupon-top">
              <strong>First 100 tickets</strong>
              <span className="ot-badge ot-badge-ok">Free</span>
            </div>
            <p className="ot-help">Included with every free event.</p>
            <div className="ot-coupon-top" style={{ marginTop: 12 }}>
              <strong>{extra} more tickets</strong>
              <span className="ot-price">{formatCedis(quote.pricePesewas)}</span>
            </div>
            <p className="ot-help">GH¢ 0.50 each, plus payment fee.</p>
            <div className="ot-pack-chips" style={{ marginTop: 10 }}>
              {FREE_PACKS.map((item) => (
                <button key={item.size} className="ot-chip" type="button" aria-pressed={pack === item.size} onClick={() => setPack(item.size)}>
                  +{item.size} · {formatCedis(item.facePesewas)}
                </button>
              ))}
            </div>
          </div>
          <div className="ot-card ot-toggle">
            <ChatIcon />
            <div className="ot-main">
              <strong>Send tickets on WhatsApp</strong>
              <span className="ot-sub">GH¢ 0.50 per ticket + 1.95% · adds GH¢ 127.49</span>
            </div>
            <button className={whatsapp ? "ot-switch is-on" : "ot-switch"} type="button" aria-pressed={whatsapp} aria-label="Send tickets on WhatsApp" onClick={() => setWhatsapp((value) => !value)}>
              <i />
            </button>
          </div>
          <p className="ot-help">Guests pay GH¢ 0.00.</p>
        </form>
        <Dock pay={<div className="ot-pay-row"><span className="ot-meta" style={{ margin: 0 }}>To pay now</span><strong>{face}</strong></div>}>
          <button className="ot-btn" type={live ? "submit" : "button"} form="ot-free">{pay}</button>
        </Dock>
      </div>
      <ToolsLegal />
    </Frame>
  );
}

export function PacksScreen({
  live,
  eventId,
  organiserName,
  viewHref,
  backHref,
  title,
  used,
  allowance,
  notice,
}: {
  live: boolean;
  eventId: string;
  organiserName: string;
  viewHref: string;
  backHref: string;
  title: string;
  used: number;
  allowance: number;
  notice: string | null;
}) {
  const [size, setSize] = useState(100);
  const [packKey] = useState(() => (live ? crypto.randomUUID() : "preview"));
  const selected = FREE_PACKS.find((item) => item.size === size) ?? FREE_PACKS[1];
  const pay = `Pay ${formatCedis(selected.pricePesewas)} with MoMo`;
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top">
        <BackButton href={backHref} />
        <h1>Add free tickets</h1>
        <span />
      </div>
      {notice ? <p className="ot-banner" role="status">{notice}</p> : null}
      <div className="ot-split ot-body">
        <form id="ot-pack" className="ot-pack-form" action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
          <input type="hidden" name="action" value="pack" />
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="size" value={String(size)} />
          <input type="hidden" name="idempotencyKey" value={packKey} />
          <p className="ot-lead">{title} · {used} of {allowance} free tickets used</p>
          {FREE_PACKS.map((item) => (
            <button key={item.size} className={size === item.size ? "ot-choice is-on" : "ot-choice"} type="button" onClick={() => setSize(item.size)}>
              <span className="ot-radio" />
              <span className="ot-main"><strong>{item.size} more free tickets</strong></span>
              <span className="ot-price">{formatCedis(item.pricePesewas)}</span>
            </button>
          ))}
          <p className="ot-help">Includes payment fee. Packs are not refunded.</p>
          <p className="ot-help-row"><HelpIcon /><span>Need help? <Link href="/help">Help centre</Link></span></p>
        </form>
        <Dock>
          <button className="ot-btn" type={live ? "submit" : "button"} form="ot-pack">{pay}</button>
        </Dock>
      </div>
      <ToolsLegal />
    </Frame>
  );
}

export function CouponsScreen({
  organiserName,
  viewHref,
  backHref,
  createHref,
  detailBase,
  coupons,
  notice,
}: {
  organiserName: string;
  viewHref: string;
  backHref: string;
  createHref: string;
  detailBase: string;
  coupons: CouponListItem[];
  notice: string | null;
}) {
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top">
        <BackButton href={backHref} />
        <h1>Coupons</h1>
        <Link className="ot-plus" href={createHref} aria-label="Create a coupon"><PlusIcon /></Link>
      </div>
      {notice ? <p className="ot-banner" role="status">{notice}</p> : null}
      <div className="ot-split ot-body">
        <div>
          <p className="ot-lead">Discounts come off the ticket price.</p>
          {coupons.map((coupon) => (
            <Link className="ot-card ot-coupon" href={detailBase.startsWith("/preview/") ? detailBase : `${detailBase}${encodeURIComponent(coupon.code)}`} key={coupon.code}>
              <div className="ot-coupon-top">
                <strong>{coupon.code}</strong>
                <span className={coupon.tone === "ok" ? "ot-badge ot-badge-ok" : coupon.tone === "bad" ? "ot-badge ot-badge-bad" : "ot-badge ot-badge-off"}>{coupon.status}</span>
              </div>
              <span className="ot-sub">{coupon.detail}</span>
              <span className="ot-sub" style={{ color: "var(--ink)", fontWeight: 700 }}>{coupon.used}</span>
            </Link>
          ))}
        </div>
        <Dock>
          <Link className="ot-btn" href={createHref}><PlusIcon /> Create a coupon</Link>
        </Dock>
      </div>
      <ToolsLegal />
    </Frame>
  );
}

export function NewCouponScreen({
  live,
  eventId,
  organiserName,
  viewHref,
  backHref,
  notice,
  sample,
  tierName,
  tierPrice,
}: {
  live: boolean;
  eventId: string;
  organiserName: string;
  viewHref: string;
  backHref: string;
  notice: string | null;
  sample: boolean;
  tierName: string;
  tierPrice: number;
}) {
  const [code, setCode] = useState(sample ? "SUNSET20" : "");
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState(sample ? "20" : "");
  const [tier, setTier] = useState(tierName);
  const card = couponCard(tierPrice, kind, value || (sample ? "20" : "0"));
  const organiserGets = kind === "percent" && Number(value)
    ? formatCedis(Math.round(tierPrice * (1 - Number(value) / 100)))
    : formatCedis(tierPrice);
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top">
        <Link className="og-icon" href={backHref} aria-label="Close"><CloseIcon /></Link>
        <h1>New coupon</h1>
        <span />
      </div>
      {notice ? <p className="ot-banner" role="status">{notice}</p> : null}
      <div className="ot-split ot-body">
        <form id="ot-coupon" action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
          <input type="hidden" name="action" value="coupon" />
          <input type="hidden" name="from" value="setup" />
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="kind" value={kind} />
          <label className="ot-label" htmlFor="ot-code">Code</label>
          <div className="ot-field is-focus">
            <input id="ot-code" name="code" value={code} maxLength={24} autoCapitalize="characters" onChange={(event) => setCode(event.target.value.toUpperCase())} />
            <button className="ot-link" type="button" onClick={() => setCode(`TKT${Math.floor(1000 + Math.random() * 9000)}`)}>Generate</button>
          </div>
          <span className="ot-label" id="ot-discount">Discount</span>
          <div className="ot-discount-row">
            <div className="ot-kind" role="group" aria-labelledby="ot-discount">
              <button className="ot-chip" type="button" aria-pressed={kind === "percent"} onClick={() => setKind("percent")}>%</button>
              <button className="ot-chip" type="button" aria-pressed={kind === "fixed"} onClick={() => setKind("fixed")}>GH¢</button>
            </div>
            <div className="ot-field">
              <input name="value" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} aria-label="Discount amount" />
              <span className="ot-meta" style={{ margin: 0 }}>{kind === "percent" ? "% off" : "off"}</span>
            </div>
          </div>
          <span className="ot-label">Applies to</span>
          <div className="ot-chips ot-apply-chips">
            {(sample ? ["General Admission", "Crew of 4", "VIP"] : [tierName]).map((item) => (
              <button key={item} className="ot-chip" type="button" aria-pressed={tier === item} onClick={() => setTier(item)}>
                {item} {tier === item ? <CheckIcon /> : null}
              </button>
            ))}
          </div>
          <div className="ot-uses-row">
            <div>
              <label className="ot-label" htmlFor="ot-uses">Total uses</label>
              <input id="ot-uses" className="ot-field" name="maxUses" inputMode="numeric" defaultValue={sample ? "50" : ""} />
            </div>
            <div>
              <label className="ot-label" htmlFor="ot-ends">Ends</label>
              <label className="ot-field" htmlFor="ot-ends">
                <CalIcon />
                <input id="ot-ends" name="expires" type={live ? "datetime-local" : "text"} defaultValue={sample ? "Sat 12 Dec" : ""} />
              </label>
            </div>
          </div>
          <div className="ot-preview" style={{ marginTop: 14 }}>
            <div className="ot-meta" style={{ margin: 0 }}>Buyer preview</div>
            <div className="ot-coupon-top" style={{ marginTop: 4 }}>
              <span>{tierName}</span>
              <span><s className="ot-meta">{card.struck}</s> <b>{card.free ? "Free" : card.next}</b></span>
            </div>
            <p className="ot-help">You get {organiserGets} ({formatCedis(tierPrice)} − {kind === "percent" ? `${value || "0"}%` : formatCedis(0)}).</p>
          </div>
        </form>
        <Dock>
          <button className="ot-btn" type={live ? "submit" : "button"} form="ot-coupon">Create coupon</button>
        </Dock>
      </div>
      <ToolsLegal />
    </Frame>
  );
}

export function CouponDetailScreen({
  live,
  eventId,
  organiserName,
  viewHref,
  backHref,
  code,
  used,
  limit,
  discountGiven,
  detail,
  redemptions,
  notice,
}: {
  live: boolean;
  eventId: string;
  organiserName: string;
  viewHref: string;
  backHref: string;
  code: string;
  used: number;
  limit: number | null;
  discountGiven: string;
  detail: string;
  redemptions: { name: string; meta: string; amount: string; tone: "gold" | "ok" | "sand" }[];
  notice: string | null;
}) {
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top">
        <BackButton href={backHref} />
        <h1>{code}</h1>
        <span />
      </div>
      {notice ? <p className="ot-banner" role="status">{notice}</p> : null}
      <div className="ot-split ot-body">
        <div>
          <div className="ot-stats">
            <div className="ot-stat"><div className="k">Used</div><div className="v">{used}{limit != null ? <span className="ot-meta"> / {limit}</span> : null}</div></div>
            <div className="ot-stat"><div className="k">Discount given</div><div className="v">{discountGiven}</div></div>
          </div>
          <p className="ot-lead">{detail}</p>
          <h2 className="ot-sec">Redemptions</h2>
          {redemptions.length === 0 ? <p className="ot-help">No redemptions yet.</p> : null}
          {redemptions.map((row) => (
            <div className="ot-guest" key={row.name}>
              <span className={row.tone === "gold" ? "ot-avatar is-gold" : row.tone === "ok" ? "ot-avatar is-ok" : "ot-avatar"}>{row.name.slice(0, 1)}</span>
              <div className="ot-main">
                <strong>{row.name}</strong>
                <span className="ot-sub">{row.meta}</span>
              </div>
              <span className="ot-price">{row.amount}</span>
            </div>
          ))}
          <div className="ot-actions">
            <button type="button"><PencilIcon /> Change limit</button>
            <button type="button" onClick={() => navigator.clipboard?.writeText(code)}><CopyIcon /> Copy code</button>
          </div>
        </div>
        <Dock>
          <form action={live ? "/api/organizer" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
            <input type="hidden" name="action" value="invalidate" />
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="code" value={code} />
            <button className="ot-danger" type={live ? "submit" : "button"}><BanIcon /> Invalidate code</button>
          </form>
          <p className="ot-help" style={{ textAlign: "center" }}>Stops new uses now. Tickets already bought keep their price.</p>
        </Dock>
      </div>
      <ToolsLegal />
    </Frame>
  );
}

function badgeClass(tone: TeamPerson["tone"]) {
  switch (tone) {
    case "owner":
      return "ot-badge ot-badge-ink";
    case "cohost":
    case "ok":
      return "ot-badge ot-badge-ok";
    case "gate":
    case "gold":
      return "ot-badge ot-badge-gold";
    default: {
      const neverTone: never = tone;
      return neverTone;
    }
  }
}

export function HostsListScreen({
  live,
  eventId,
  organiserName,
  viewHref,
  backHref,
  doneHref,
  addHref,
  rolesHref,
  people,
  notice,
  gap,
  showRoles = true,
  checkedIn,
}: {
  live: boolean;
  eventId: string;
  organiserName: string;
  viewHref: string;
  backHref: string;
  doneHref: string;
  addHref: string;
  rolesHref: string;
  people: TeamPerson[];
  notice: string | null;
  gap: string | null;
  showRoles?: boolean;
  checkedIn?: number;
}) {
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top">
        <BackButton href={backHref} />
        <h1>Hosts and gate staff</h1>
        <Link className="ot-done" href={doneHref}>Done</Link>
      </div>
      {notice ? <p className="ot-banner" role="status">{notice}</p> : null}
      {gap ? <p className="ot-banner">{gap}</p> : null}
      <main className="ot-split ot-body">
        <div>
          {typeof checkedIn === "number" ? (
            <div className="ot-card ot-gate-count">
              <span>Checked in:</span> <strong>{checkedIn}</strong>
            </div>
          ) : null}
          <p className="ot-lead">Gate staff can only scan tickets. If a scanner locks after 5 wrong backup codes, you can unlock it here.</p>
          {people.map((person) => (
            <div className={person.lift ? "ot-person is-lift" : "ot-person"} key={`${person.name}-${person.meta}`}>
              <span className={person.tone === "owner" ? "ot-avatar is-ink" : person.tone === "cohost" || person.tone === "gold" ? "ot-avatar is-gold" : "ot-avatar"}>{person.initial}</span>
              <div className="ot-main">
                <strong>{person.name}</strong>
                <span className="ot-sub">{person.meta}</span>
              </div>
              {person.badge ? <span className={badgeClass(person.tone)}>{person.badge}</span> : null}
              {person.trash ? <button className="ot-trash" type="button" aria-label={`Remove ${person.name}`}><TrashIcon /></button> : null}
            </div>
          ))}
          {showRoles ? (
            <p className="ot-help">
              <Link href={rolesHref}>What each role can do</Link>
            </p>
          ) : null}
          {live ? (
            <form className="ot-card" action="/api/organizer/gate" method="post" style={{ marginTop: 12 }}>
              <input type="hidden" name="action" value="create" />
              <input type="hidden" name="eventId" value={eventId} />
              <label className="ot-label" htmlFor="ot-staff">Staff name</label>
              <input id="ot-staff" className="ot-field" name="label" defaultValue="Door" maxLength={80} />
              <button className="ot-add" type="submit">Create scanner link</button>
            </form>
          ) : null}
        </div>
        <Dock>
          <Link className="ot-btn" href={addHref}><PlusIcon /> Add a person</Link>
        </Dock>
      </main>
      {showRoles ? <ToolsLegal /> : null}
    </Frame>
  );
}

export function UnlockScreen({
  live,
  eventId,
  linkId,
  organiserName,
  viewHref,
  backHref,
  waitHref,
  people,
}: {
  live: boolean;
  eventId: string;
  linkId: string;
  organiserName: string;
  viewHref: string;
  backHref: string;
  waitHref: string;
  people: TeamPerson[];
}) {
  return (
    <Frame organiserName={organiserName} viewHref={viewHref}>
      <div className="ot-top">
        <BackButton href={backHref} />
        <h1>Hosts and gate staff</h1>
        <span />
      </div>
      <div className="ot-body">
        <div className="ot-lock">
          <strong><LockIcon /> Gate A scanner is locked</strong>
          <p className="ot-help">Yaw typed 5 wrong backup codes at 8:14 PM. Code entry opens again by itself in <b>4:52</b>. QR scanning still works.</p>
        </div>
        {people.map((person) => (
          <div className="ot-guest" key={person.name}>
            <span className={person.tone === "owner" ? "ot-avatar is-ink" : person.tone === "gold" ? "ot-avatar is-gold" : "ot-avatar is-ok"}>{person.initial}</span>
            <div className="ot-main">
              <strong>{person.name}</strong>
              <span className="ot-sub">{person.meta}</span>
            </div>
            {person.badge ? <span className={badgeClass(person.tone)}>{person.badge}</span> : null}
          </div>
        ))}
      </div>
      <div className="ot-overlay">
        <Link className="ot-scrim" href={waitHref} aria-label="Wait" />
        <div className="ot-dialog" role="dialog" aria-modal="true" aria-labelledby="ot-unlock">
          <h2 id="ot-unlock">Unlock Gate A now?</h2>
          <p>Only unlock if you trust who is at the gate. Five wrong codes in a row can mean someone is guessing. Yaw gets 5 new tries.</p>
          <form action={live ? "/api/organizer/gate" : undefined} method="post" onSubmit={live ? undefined : (event) => event.preventDefault()}>
            <input type="hidden" name="action" value="unlock" />
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="linkId" value={linkId} />
            <button className="ot-btn" type={live ? "submit" : "button"}>Unlock now</button>
          </form>
          <Link className="ot-wait" href={waitHref}>Wait 4:52</Link>
        </div>
      </div>
      <ToolsLegal />
    </Frame>
  );
}
