"use client";

import { useEffect, useState } from "react";

import { BackIcon, CheckIcon, SendIcon, WalletIcon } from "@/components/ticket/icons";
import type { PastBadge, PastCard, TicketListView, UpcomingCard } from "@/lib/tickets/my-tickets";

import { ChevronIcon, LinkIcon, ReceiptMini, TicketIcon } from "./icons";
import { PosterMark } from "./PosterMark";

function QuantityLine({ text }: { text: string }) {
  const mark = text.indexOf(" · ");
  if (mark === -1) return <p className="mtk-qty">{text}</p>;
  return (
    <p className="mtk-qty">
      <strong>{text.slice(0, mark)}</strong>
      <span>{text.slice(mark)}</span>
    </p>
  );
}

function DevicePhrase() {
  return (
    <>
      <span className="mtk-phone">this phone</span>
      <span className="mtk-device">this device</span>
    </>
  );
}

function cachedPass(reference: string): boolean {
  try {
    const raw = localStorage.getItem(`myticket-pass:${reference}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { tickets?: unknown };
    return Array.isArray(parsed.tickets) && parsed.tickets.length > 0;
  } catch {
    return false;
  }
}

function badgeLabel(badge: PastBadge): string {
  switch (badge) {
    case "attended":
      return "Attended";
    case "refunded":
      return "Refunded";
    case "cancelled":
      return "Cancelled";
    default: {
      const never: never = badge;
      return never;
    }
  }
}

function UpcomingCards({
  cards,
  selected,
  readyIds,
  listOnly,
  onSelect,
}: {
  cards: UpcomingCard[];
  selected: string;
  readyIds: ReadonlySet<string>;
  listOnly: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="mtk-list">
      {cards.map((card) => {
        const on = !listOnly && card.id === selected;
        const ready = card.offline === "ready" || readyIds.has(card.id);
        return (
          <button
            key={card.id}
            type="button"
            className={on ? "mtk-card is-on" : "mtk-card"}
            aria-pressed={on}
            onClick={() => onSelect(card.id)}
          >
            <PosterMark tone={card.poster} label={card.posterLabel} size="card" />
            <span className="mtk-card-copy">
              <span className="mtk-when">{card.listWhen}</span>
              <span className="mtk-name">{card.title}</span>
              <span className="mtk-muted mtk-venue">{card.venue}</span>
              {card.transferred ? (
                <span className="mtk-pill mtk-pill-transfer">
                  <SendIcon size={14} />
                  {card.transferred.label}
                </span>
              ) : (
                <span className={`mtk-pill mtk-pill-${card.quantityTone}`}>{card.quantityLabel}</span>
              )}
              {card.transferred ? (
                <span className="mtk-muted mtk-status">{card.transferred.note}</span>
              ) : ready ? (
                <span className="mtk-ready">
                  <CheckIcon size={14} />
                  Ready offline on <DevicePhrase />
                </span>
              ) : (
                <span className="mtk-muted mtk-status">Open once online to save for offline</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PastCards({ groups }: { groups: TicketListView["past"] }) {
  return (
    <div className="mtk-past-list">
      {groups.map((group) => (
        <section key={group.month} className="mtk-month">
          <h2>{group.month}</h2>
          {group.cards.map((card) => (
            <PastRow key={card.id} card={card} />
          ))}
        </section>
      ))}
    </div>
  );
}

function PastRow({ card }: { card: PastCard }) {
  return (
    <article className="mtk-past">
      <div className="mtk-past-top">
        <span className="mtk-dblock">
          <span>{card.weekday}</span>
          <span>{card.day}</span>
        </span>
        <span className="mtk-past-copy">
          <span className="mtk-name">{card.title}</span>
          <span className="mtk-muted">{card.detail}</span>
        </span>
        <span className={`mtk-badge mtk-badge-${card.badge}`}>
          {card.badge === "attended" ? <CheckIcon size={14} /> : null}
          {badgeLabel(card.badge)}
        </span>
      </div>
      {card.paid || card.refund ? (
        <div className="mtk-past-foot">
          {card.paid ? (
            <p className="mtk-paid">
              <span className="mtk-muted">
                Paid <strong>{card.paid.amount}</strong> · {card.paid.method}
              </span>
              {card.receiptHref ? (
                <a className="mtk-receipt-link" href={card.receiptHref}>
                  <ReceiptMini />
                  Receipt
                </a>
              ) : null}
            </p>
          ) : null}
          {card.refund ? (
            <div className="mtk-refund">
              <p className="mtk-muted">{card.refund.headline}</p>
              <p className="mtk-muted">
                Ticket price refunded <strong>{card.refund.price}</strong>
              </p>
              <p className="mtk-fine">{card.refund.fees}</p>
              {card.receiptHref ? <a href={card.receiptHref}>Receipt</a> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function MyTicketsScreen(view: TicketListView) {
  const [selected, setSelected] = useState(view.upcoming[0]?.id ?? "");
  const [readyIds, setReadyIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!view.live) return;
    const next = new Set<string>();
    for (const card of view.upcoming) {
      if (cachedPass(card.reference)) next.add(card.id);
    }
    setReadyIds(next);
  }, [view.live, view.upcoming]);

  const current = view.upcoming.find((card) => card.id === selected) ?? view.upcoming[0];
  const count = view.upcoming.length;
  const upcomingLabel = count > 0 && view.mode !== "empty" && view.mode !== "loading" ? `Upcoming · ${count}` : "Upcoming";
  const upcomingOn = view.mode !== "past";
  const width = view.listOnly ? "mid" : view.mode === "upcoming" && count > 0 ? "wide" : "mid";

  return (
    <div className={`mtk-wrap mtk-wrap-${width}`}>
      <div className="mtk-bar">
        <a className="mtk-icon" href={view.backHref} aria-label="Back">
          <BackIcon size={20} />
        </a>
        <h1>My tickets</h1>
        <span className="mtk-icon-spacer" />
      </div>
      <div className="mtk-body">
        <nav className="mtk-tabs" aria-label="Ticket lists">
          <a href={view.upcomingHref} aria-current={upcomingOn ? "page" : undefined}>
            {upcomingLabel}
          </a>
          <a href={view.pastHref} aria-current={view.mode === "past" ? "page" : undefined}>
            Past
          </a>
        </nav>

        {view.mode === "loading" ? (
          <div className="mtk-skel" aria-busy="true">
            <p className="mtk-sr">Loading tickets</p>
            {[0, 1, 2].map((item) => (
              <div key={item} className="mtk-skel-card">
                <span />
                <span>
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            ))}
            <p className="mtk-note">
              Tickets saved on <DevicePhrase /> open even while this loads.
            </p>
          </div>
        ) : null}

        {view.mode === "empty" ? (
          <div className="mtk-empty">
            <span className="mtk-empty-mark">
              <TicketIcon />
            </span>
            <h2>No tickets yet</h2>
            <p>Tickets you buy show up here and work offline at the gate.</p>
            <a className="mtk-btn mtk-btn-primary" href={view.eventsHref}>
              Find events
            </a>
            <a className="mtk-btn mtk-btn-quiet" href={view.findHref}>
              Find my tickets
            </a>
          </div>
        ) : null}

        {view.mode === "upcoming" && !current ? (
          <div className="mtk-empty">
            <h2>No upcoming tickets</h2>
            <p>Past tickets stay on the Past tab.</p>
            <a className="mtk-btn mtk-btn-primary" href={view.pastHref}>
              Past tickets
            </a>
          </div>
        ) : null}

        {view.mode === "upcoming" && current ? (
          <div className="mtk-split">
            <div className="mtk-col">
              <UpcomingCards cards={view.upcoming} selected={current.id} readyIds={readyIds} listOnly={view.listOnly === true} onSelect={setSelected} />
              {view.listOnly ? null : <a className="mtk-btn mtk-btn-primary mtk-open-phone" href={current.openHref}>
                Open ticket · {current.openLabel}
              </a>}
              {view.listOnly ? null : <a className="mtk-miss" href={view.findHref}>
                <LinkIcon />
                <span>
                  <strong>Missing a ticket?</strong>
                  <span className="mtk-muted">Bought as a guest with another email or phone? Link it here.</span>
                </span>
                <ChevronIcon />
              </a>}
            </div>
            {view.listOnly ? null : <aside className="mtk-detail" aria-label={current.title}>
              <PosterMark tone={current.poster} label={current.heroLabel} size="hero" />
              <div className="mtk-detail-copy">
                <h2>{current.title}</h2>
                <p className="mtk-place">
                  {current.detailWhen} · {current.detailPlace}
                </p>
                <QuantityLine text={current.detailMeta} />
                {current.offline === "ready" || readyIds.has(current.id) ? (
                  <p className="mtk-ready">
                    <CheckIcon size={14} />
                    Ready offline on <DevicePhrase />
                  </p>
                ) : (
                  <p className="mtk-muted">Open once online to save for offline</p>
                )}
                <a className="mtk-btn mtk-btn-primary" href={current.openHref}>
                  Open ticket
                </a>
                {view.live ? (
                  <a className="mtk-btn mtk-btn-quiet mtk-btn-sm" href={`/tickets/${encodeURIComponent(current.reference)}/transfer`}>
                    <SendIcon size={16} />
                    Transfer
                  </a>
                ) : (
                  <button type="button" className="mtk-btn mtk-btn-quiet mtk-btn-sm" aria-describedby="mtk-transfer-note">
                    <SendIcon size={16} />
                    Transfer
                  </button>
                )}
                {view.live ? null : (
                  <p id="mtk-transfer-note" className="mtk-sr">
                    Transfers are not available yet.
                  </p>
                )}
                <a className="mtk-btn mtk-btn-quiet mtk-btn-sm" href={current.walletHref}>
                  <WalletIcon size={16} />
                  Send the Wallet pass to my phone
                </a>
              </div>
            </aside>}
          </div>
        ) : null}

        {view.mode === "past" && view.past.length === 0 ? (
          <div className="mtk-empty">
            <h2>No past tickets</h2>
            <p>Tickets move here after the event.</p>
          </div>
        ) : null}

        {view.mode === "past" && view.past.length > 0 ? <PastCards groups={view.past} /> : null}
      </div>
    </div>
  );
}
