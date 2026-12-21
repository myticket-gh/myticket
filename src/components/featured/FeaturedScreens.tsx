"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import {
  DAILY_RATE_PESEWAS,
  formatFeaturedCedis,
  featuredQuote,
  PLACEMENT_LABEL,
  SAMPLE_DECEMBER_2026,
  slotTitle,
  type FeaturedPlacement,
  type FeaturedSlotRow,
} from "@/lib/featured/model";
import "@/styles/featured.css";

export type FeaturedEventView = {
  id: string;
  title: string;
  when: string;
  whenLong: string;
  dateLine: string;
  venue: string;
  organiser: string;
  city: string;
  category: string;
  eventDay: string;
};

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v4M12 17v4M4.9 6.5l2.8 2.8M16.3 14.7l2.8 2.8M3 12h4M17 12h4M4.9 17.5l2.8-2.8M16.3 9.3l2.8-2.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 5 6v6c0 5 3.2 7.8 7 9 3.8-1.2 7-4 7-9V6l-7-3Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="m9 12 2 2 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20h4l10-10-4-4L4 16v4Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function FeaturedChrome({
  title,
  backHref,
  organiser,
  url,
  action,
  hideBar = false,
  children,
}: {
  title: string;
  backHref: string;
  organiser: string;
  url: string;
  action?: ReactNode;
  hideBar?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="ft-root">
      <div className="ft-browser" aria-hidden="true">
        <span />
        <span />
        <span />
        <p>{url}</p>
      </div>
      <header className="ft-top">
        <Link className="ft-brand" href="/">
          My Ticket
        </Link>
        <Link className="ft-pill" href="/organizer">
          Organiser
        </Link>
        <nav className="ft-nav" aria-label="Organiser">
          <Link href="/organizer">Dashboard</Link>
          <Link href="/organizer/events">Events</Link>
          <Link href="/organizer/payouts">Payouts</Link>
          <Link href="/organizer/featured">Featured</Link>
        </nav>
        <Link className="ft-view" href="/">
          View as buyer
        </Link>
        <Link className="ft-org" href="/organizer">
          {organiser}
        </Link>
      </header>
      <div className={hideBar ? "ft-shell ft-shell-receipt" : "ft-shell"}>
        <div className="ft-main">
          {hideBar ? (
            <h1 className="ft-sr">{title || "Payment received"}</h1>
          ) : (
            <div className="ft-bar">
            <Link className="ft-back" href={backHref} aria-label="Back">
              <BackIcon />
            </Link>
              <h1>{title}</h1>
              <span />
            </div>
          )}
          {children}
        </div>
        {action ? <div className="ft-side">{action}</div> : null}
      </div>
      <footer className="ft-foot">
        <span>© 2026 My Ticket</span>
        <nav aria-label="Footer">
          <Link href="/help">Help centre</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/contact">Contact us</Link>
        </nav>
      </footer>
    </div>
  );
}

function PosterArt({ compact = false, wide = false }: { compact?: boolean; wide?: boolean }) {
  const cls = compact ? "ft-poster ft-poster-sm" : wide ? "ft-poster ft-poster-wide" : "ft-poster";
  return (
    <div className={cls} aria-hidden="true">
      <span className="ft-poster-badge">{compact || wide ? "+ Featured" : "Featured"}</span>
      <strong>
        ACCRA
        <br />
        SUNSET
        <br />
        SESSIONS
      </strong>
    </div>
  );
}

export function PlacementScreen({
  event,
  placement,
  nextHref,
  backHref,
  preview = false,
}: {
  event: FeaturedEventView;
  placement: FeaturedPlacement;
  nextHref: string;
  backHref: string;
  preview?: boolean;
}) {
  const [picked, setPicked] = useState<FeaturedPlacement>(placement);
  const href = preview ? nextHref : `${nextHref}?placement=${picked}`;
  return (
    <FeaturedChrome
      title="Get featured"
      backHref={backHref}
      organiser={event.organiser}
      url="myticket.gh/organiser/featured/new"
      action={
        <Link className="ft-btn" href={href}>
          See preview
        </Link>
      }
    >
      <p className="ft-sub">
        {event.title} · {event.when}
      </p>
      <div className="ft-choices" role="radiogroup" aria-label="Placement">
        {(
          [
            ["accra_homepage", "Top of Discover for Accra · 3 slots a day"],
            ["category_top", `${event.category} in ${event.city} · 3 slots a day`],
            ["all_cities", "Accra, Kumasi, Tema, Takoradi · 3 slots a day"],
          ] as const
        ).map(([id, copy]) => (
          <label key={id} className={picked === id ? "ft-choice is-on" : "ft-choice"}>
            <input
              type="radio"
              name="placement"
              value={id}
              checked={picked === id}
              onChange={() => setPicked(id)}
            />
            <span className="ft-radio" />
            <span className="ft-choice-copy">
              <strong>{PLACEMENT_LABEL[id]}</strong>
              <em>{copy}</em>
            </span>
            <b>{formatFeaturedCedis(DAILY_RATE_PESEWAS[id])}/day</b>
          </label>
        ))}
      </div>
      <p className="ft-note">
        Each city&apos;s Featured row shows up to 3 events a day. All 4 cities slots use one of those 3, so a day can fill up. Plus the
        Payment fee (1.95%), shown before you pay.
      </p>
      <p className="ft-line">
        <SparkIcon />
        <span>Your event shows with a &quot;Featured&quot; label. Buyers always see it is a paid placement.</span>
      </p>
      <p className="ft-line">
        <ShieldIcon />
        <span>
          We check your poster and words before it goes live, usually within 2 hours. If we say no, you get the Featured price back. The
          Payment fee (1.95%) is not refunded.
        </span>
      </p>
      <div className="ft-dock">
        <Link className="ft-btn" href={href}>
          See preview
        </Link>
      </div>
    </FeaturedChrome>
  );
}

export function PreviewScreen({
  event,
  placement,
  changeHref,
  datesHref,
  backHref,
}: {
  event: FeaturedEventView;
  placement: FeaturedPlacement;
  changeHref: string;
  datesHref: string;
  backHref: string;
  preview?: boolean;
}) {
  const label = placement === "accra_homepage" ? "Accra homepage" : PLACEMENT_LABEL[placement];
  return (
    <FeaturedChrome
      title="Preview"
      backHref={backHref}
      organiser={event.organiser}
      url="myticket.gh/organiser/featured/preview"
      action={
        <div className="ft-side-stack">
          <Link className="ft-btn ft-btn-soft" href={changeHref}>
            Change placement
          </Link>
          <Link className="ft-btn" href={datesHref}>
            Pick dates
          </Link>
        </div>
      }
    >
      <p className="ft-sub">{label} · how buyers will see it</p>
      <article className="ft-card">
        <PosterArt />
        <p className="ft-when">{event.dateLine}</p>
        <h2>{event.title}</h2>
        <p className="ft-meta">
          {event.venue} · by {event.organiser}
        </p>
      </article>
      <p className="ft-line">
        <PencilIcon />
        <span>Poster and title come from your event page. Change them there first if needed.</span>
      </p>
      <div className="ft-dock ft-dock-split">
        <Link className="ft-btn ft-btn-soft" href={changeHref}>
          Change placement
        </Link>
        <Link className="ft-btn" href={datesHref}>
          Pick dates
        </Link>
      </div>
    </FeaturedChrome>
  );
}

function monthCells() {
  // December 2026 starts on Tuesday. Monday-first grid.
  const blanks = 1;
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  return { blanks, days };
}

export function DatesScreen({
  event,
  placement,
  backHref,
  preview = false,
  payAction,
}: {
  event: FeaturedEventView;
  placement: FeaturedPlacement;
  backHref: string;
  preview?: boolean;
  payAction?: string;
}) {
  const [picked, setPicked] = useState<FeaturedPlacement>(placement);
  const [preset, setPreset] = useState<"3" | "7" | "until">("7");
  const daysCount = preset === "3" ? 3 : preset === "until" ? 20 : 7;
  const quote = featuredQuote(preview ? "accra_homepage" : picked, preview ? 7 : daysCount);
  const { blanks, days } = monthCells();
  const selected = useMemo(
    () =>
      new Set(
        preview || preset === "7"
          ? [12, 13, 14, 15, 16, 17, 18]
          : preset === "3"
            ? [12, 13, 14]
            : Array.from({ length: 20 }, (_, i) => 12 + i).filter((d) => d <= 31),
      ),
    [preset, preview],
  );
  const startDate = "2026-12-12";
  const endDate = preview || preset === "7" ? "2026-12-18" : preset === "3" ? "2026-12-14" : "2026-12-31";
  const runLabel =
    preview || preset === "7"
      ? "Sat 12 – Fri 18 Dec · 7 days"
      : preset === "3"
        ? "Sat 12 – Mon 14 Dec · 3 days"
        : "Sat 12 – Thu 31 Dec · 20 days";

  return (
    <FeaturedChrome
      title="Get featured"
      backHref={backHref}
      organiser={event.organiser}
      url="myticket.gh/organiser/featured"
      action={
        preview ? (
          <button className="ft-btn ft-pay" type="button">
            Pay {formatFeaturedCedis(quote.totalPesewas)} with MoMo
          </button>
        ) : (
          <button className="ft-btn ft-pay" type="submit" form="featured-pay">
            Pay {formatFeaturedCedis(quote.totalPesewas)} with MoMo
          </button>
        )
      }
    >
      <div className="ft-event-pill">
        <PosterArt compact />
        <div>
          <strong>{event.title}</strong>
          <span>{event.whenLong}</span>
        </div>
      </div>
      <h2 className="ft-hero">Put your event in front of more people</h2>
      <p className="ft-sub">
        Your event appears in Featured, always labelled <b>Featured</b>.
      </p>
      <p className="ft-launch">LAUNCH PRICES</p>
      <h3 className="ft-h">Where it shows</h3>
      <div className="ft-choices" role="radiogroup" aria-label="Where it shows">
        {(
          [
            ["accra_homepage", "Discover · Featured in Accra", "Top of the home page, mobile and desktop"],
            ["category_top", `Top of ${event.category} in ${event.city}`, "First card on the category page"],
            ["all_cities", "All 4 cities", "Accra, Kumasi, Tema, Takoradi"],
          ] as const
        ).map(([id, title, copy]) => (
          <label key={id} className={picked === id ? "ft-choice is-on" : "ft-choice"}>
            <input type="radio" name="placement-p1" checked={picked === id} onChange={() => setPicked(id)} />
            <span className="ft-radio" />
            <span className="ft-choice-copy">
              <strong>{title}</strong>
              <em>{copy}</em>
            </span>
            <b>
              {formatFeaturedCedis(DAILY_RATE_PESEWAS[id])}
              <small>per day</small>
            </b>
          </label>
        ))}
      </div>
      <h3 className="ft-h">Pick days</h3>
      <div className="ft-presets">
        <button type="button" className={preset === "3" ? "is-on" : ""} onClick={() => setPreset("3")}>
          3 days
        </button>
        <button type="button" className={preset === "7" ? "is-on" : ""} onClick={() => setPreset("7")}>
          7 days
        </button>
        <button type="button" className={preset === "until" ? "is-on" : ""} onClick={() => setPreset("until")}>
          Until event · 20 days
        </button>
      </div>
      <div className="ft-cal">
        <div className="ft-cal-head">
          <button type="button" aria-label="Previous month">
            ‹
          </button>
          <strong>December 2026</strong>
          <button type="button" aria-label="Next month">
            ›
          </button>
        </div>
        <div className="ft-cal-week" aria-hidden="true">
          <span>M</span>
          <span>T</span>
          <span>W</span>
          <span>T</span>
          <span>F</span>
          <span>S</span>
          <span>S</span>
        </div>
        <div className="ft-cal-grid">
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {days.map((day) => {
            const info = SAMPLE_DECEMBER_2026[day] ?? { remaining: 3 };
            const full = Boolean(info.full);
            const on = selected.has(day) && !full && !info.dim;
            const cls = [
              "ft-day",
              full ? "is-full" : "",
              info.dim ? "is-dim" : "",
              on ? "is-on" : "",
              info.event ? "is-event" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button key={day} type="button" className={cls} aria-disabled={full || info.dim} disabled={full || Boolean(info.dim)}>
                <span>{day}</span>
                {full ? <small>Full</small> : null}
                {!full && info.remaining > 0 && info.remaining < 3 ? <small>{info.remaining} left</small> : null}
                {info.event ? <small>• Event day</small> : null}
              </button>
            );
          })}
        </div>
        <p className="ft-legend">
          <span>Open</span>
          <span>
            <b>1 left</b> Almost full
          </span>
          <span>
            <s>Full</s> Full, can&apos;t be picked
          </span>
          <span>• Event day</span>
        </p>
      </div>
      <p className="ft-note">
        {runLabel}. Each day has 3 Featured spots in Accra (All 4 cities slots use some of them). A run can&apos;t cross a
        full day.
      </p>
      <h3 className="ft-h">Preview</h3>
      <PosterArt wide />
      <dl className="ft-fees">
        <div>
          <dt>
            {PLACEMENT_LABEL[preview ? "accra_homepage" : picked]} · Featured, {preview ? 7 : daysCount} days
          </dt>
          <dd>{formatFeaturedCedis(quote.subtotalPesewas)}</dd>
        </div>
        <div>
          <dt>Payment fee (1.95%)</dt>
          <dd>{formatFeaturedCedis(quote.paymentFeePesewas)}</dd>
        </div>
        <div className="ft-total">
          <dt>Total</dt>
          <dd>{formatFeaturedCedis(quote.totalPesewas)}</dd>
        </div>
      </dl>
      <p className="ft-line">
        <ShieldIcon />
        <span>
          Only for verified organisers with Get paid set up. We check each event before it goes live (usually within 2 hours). If the event
          is cancelled, the Featured price for unused days is refunded. The Payment fee isn&apos;t refunded.
        </span>
      </p>
      {preview ? (
        <div className="ft-dock">
          <button className="ft-btn ft-pay" type="button">
            Pay {formatFeaturedCedis(quote.totalPesewas)} with MoMo
          </button>
        </div>
      ) : (
        <form id="featured-pay" className="ft-dock" action={payAction ?? "/api/organizer/featured"} method="post">
          <input type="hidden" name="eventId" value={event.id} />
          <input type="hidden" name="placement" value={picked} />
          <input type="hidden" name="city" value={event.city.toLowerCase()} />
          <input type="hidden" name="category" value={event.category} />
          <input type="hidden" name="start" value={startDate} />
          <input type="hidden" name="end" value={endDate} />
          <input type="hidden" name="idempotencyKey" value={`featured-${event.id}-${picked}-${preset}`} />
          <button className="ft-btn ft-pay" type="submit">
            Pay {formatFeaturedCedis(quote.totalPesewas)} with MoMo
          </button>
        </form>
      )}
    </FeaturedChrome>
  );
}

export function ReceiptScreen({
  receipt,
  downloadHref,
  slotsHref,
  organiser = "Kasa Collective",
}: {
  receipt: {
    receiptCode: string;
    placement: FeaturedPlacement;
    dates: string;
    paidWith: string;
    quote: ReturnType<typeof featuredQuote>;
  };
  downloadHref: string;
  slotsHref: string;
  organiser?: string;
  preview?: boolean;
}) {
  return (
    <FeaturedChrome
      title="Payment received"
      backHref={slotsHref}
      organiser={organiser}
      url="myticket.gh/organiser/featured/pay"
      hideBar
      action={
        <div className="ft-side-stack">
          <Link className="ft-btn ft-btn-soft" href={downloadHref}>
            Download receipt
          </Link>
          <Link className="ft-btn" href={slotsHref}>
            My featured slots
          </Link>
        </div>
      }
    >
      <p className="ft-lock">myticket.gh/manage/featured/{receipt.receiptCode}</p>
      <div className="ft-ok" aria-hidden="true">
        ✓
      </div>
      <h2 className="ft-paid">Payment received</h2>
      <p className="ft-center">We&apos;ll check your poster and words, usually within 2 hours. We&apos;ll tell you by WhatsApp and email.</p>
      <dl className="ft-receipt">
        <div>
          <dt>Placement</dt>
          <dd>{PLACEMENT_LABEL[receipt.placement]}</dd>
        </div>
        <div>
          <dt>Dates</dt>
          <dd>{receipt.dates}</dd>
        </div>
        <div>
          <dt>Paid with</dt>
          <dd>{receipt.paidWith}</dd>
        </div>
        <div>
          <dt>Receipt</dt>
          <dd>{receipt.receiptCode}</dd>
        </div>
        <div>
          <dt>Featured, {receipt.quote.days} days</dt>
          <dd>{formatFeaturedCedis(receipt.quote.subtotalPesewas)}</dd>
        </div>
        <div>
          <dt>Payment fee (1.95%)</dt>
          <dd>{formatFeaturedCedis(receipt.quote.paymentFeePesewas)}</dd>
        </div>
        <div className="ft-total">
          <dt>Total</dt>
          <dd>{formatFeaturedCedis(receipt.quote.totalPesewas)}</dd>
        </div>
      </dl>
      <p className="ft-center ft-note">
        If we say no, {formatFeaturedCedis(receipt.quote.subtotalPesewas)} goes back to you. The Payment fee (
        {formatFeaturedCedis(receipt.quote.paymentFeePesewas)}) is not refunded.
      </p>
      <div className="ft-dock ft-dock-split">
        <Link className="ft-btn ft-btn-soft" href={downloadHref}>
          Download receipt
        </Link>
        <Link className="ft-btn" href={slotsHref}>
          My featured slots
        </Link>
      </div>
    </FeaturedChrome>
  );
}

function statusLabel(status: FeaturedSlotRow["status"]): string {
  if (status === "active") return "Active";
  if (status === "scheduled") return "Scheduled";
  if (status === "waiting_review" || status === "pending_payment") return "Waiting for review";
  if (status === "ended") return "Ended";
  return "Not approved";
}

function statusClass(status: FeaturedSlotRow["status"]): string {
  if (status === "active") return "ft-tag ft-tag-ok";
  if (status === "waiting_review" || status === "pending_payment") return "ft-tag ft-tag-wait";
  if (status === "refused" || status === "refunded") return "ft-tag ft-tag-no";
  return "ft-tag";
}

export function SlotsScreen({
  slots,
  featuredHref,
  backHref,
  organiser,
}: {
  slots: FeaturedSlotRow[];
  featuredHref: string;
  backHref: string;
  organiser: string;
  preview?: boolean;
}) {
  const now = slots.filter((slot) => slot.status === "active");
  const coming = slots.filter((slot) => slot.status === "scheduled" || slot.status === "waiting_review" || slot.status === "pending_payment");
  const past = slots.filter((slot) => slot.status === "ended" || slot.status === "refused" || slot.status === "refunded");

  function line(slot: FeaturedSlotRow) {
    if (slot.status === "active") return `Sat 12 – Fri 18 Dec · 3 of 7 days left · ${slot.viewsCount.toLocaleString("en-GH")} views`;
    if (slot.status === "scheduled") return "Sat 19 Dec · 1 day";
    if (slot.status === "waiting_review") return "Fri 18 – Sat 19 Dec";
    if (slot.status === "ended") return `Sat 5 – Sun 6 Dec · ${slot.viewsCount.toLocaleString("en-GH")} views`;
    return slot.refusalReason ?? "Not approved";
  }

  function group(title: string, rows: FeaturedSlotRow[]) {
    return (
      <section className="ft-group">
        <h2>{title}</h2>
        <div className="ft-table">
          <div className="ft-table-head">
            <span>Slot</span>
            <span>Dates</span>
            <span>Status</span>
          </div>
          {rows.map((slot) => (
            <article key={slot.id} className="ft-slot">
              <div>
                <strong>
                  {slot.status === "refused" || slot.status === "refunded"
                    ? PLACEMENT_LABEL[slot.placement]
                    : slot.placement === "category_top" && slot.status === "scheduled"
                      ? "Music in Accra"
                      : slotTitle(slot)}
                </strong>
                <p>{line(slot)}</p>
              </div>
              <p className="ft-slot-dates">{line(slot)}</p>
              <span className={statusClass(slot.status)}>{statusLabel(slot.status)}</span>
            </article>
          ))}
        </div>
      </section>
    );
  }

  return (
    <FeaturedChrome
      title="Featured slots"
      backHref={backHref}
      organiser={organiser}
      url="myticket.gh/organiser/featured/live"
      action={
        <Link className="ft-btn" href={featuredHref}>
          Get featured
        </Link>
      }
    >
      {group("NOW", now)}
      {group("COMING UP", coming)}
      {group("PAST", past)}
      <div className="ft-dock">
        <Link className="ft-btn" href={featuredHref}>
          Get featured
        </Link>
      </div>
    </FeaturedChrome>
  );
}
