"use client";

import { useState } from "react";

import { saveSavedEvent } from "@/lib/account/actions";
import type { SavedCard } from "@/lib/account/model";

import { AccountBar } from "./AccountShell";

export function SavedScreen({
  cards,
  back,
  findHref,
  preview,
}: {
  cards: SavedCard[];
  back: string;
  findHref: string;
  preview: boolean;
}) {
  const [items, setItems] = useState(cards);
  const count = items.length;

  async function unsave(card: SavedCard) {
    setItems((current) => current.filter((item) => item.id !== card.id));
    if (preview) return;
    const saved = await saveSavedEvent(card.id, false);
    if (!saved.ok) setItems((current) => (current.some((item) => item.id === card.id) ? current : [...current, card]));
  }

  return (
    <>
      <AccountBar title="Saved" back={back} />
      <div className={count === 0 ? "ac-wrap ac-saved ac-saved-empty" : "ac-wrap ac-wrap-wide ac-saved"}>
        {count > 0 ? (
          <>
            <p className="ac-kicker">
              {count} saved · synced to your account on every device
            </p>
            <p className="ac-fees">Prices include all fees.</p>
            <p className="ac-note">
              <Bell />
              We&apos;ll remind you the day before a saved event. Turn this off in Settings.
            </p>
            <ul className="ac-cards">
              {items.map((card) => (
                <li key={card.id} className="ac-event">
                  <a href={card.href}>
                    <Poster card={card} />
                    <span className="ac-event-copy">
                      <span className="ac-date">{card.dateLabel}</span>
                      <strong>{card.title}</strong>
                      <span className="ac-place">{card.place}</span>
                    </span>
                  </a>
                  <span className="ac-event-end">
                    {card.soldOut ? <em className="ac-sold">Sold out</em> : <strong className="ac-price">{card.priceLabel}</strong>}
                    <button type="button" aria-label={`Unsave ${card.title}`} onClick={() => void unsave(card)}>
                      <Heart />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="ac-empty">
            <span className="ac-empty-mark" aria-hidden="true">
              <Heart />
            </span>
            <h2>Nothing saved yet</h2>
            <p>
              <span className="ac-tap">Tap</span>
              <span className="ac-click">Click</span> the heart on any event to keep it here.
            </p>
            <a className="ac-btn" href={findHref}>
              Find events
            </a>
          </div>
        )}
      </div>
    </>
  );
}

function Poster({ card }: { card: SavedCard }) {
  if (card.poster.kind === "image") {
    return <span className="ac-poster ac-poster-photo" style={{ backgroundImage: `url(${card.poster.src})` }} role="img" aria-label={card.poster.alt} />;
  }
  const label = card.poster.mark === "sunset" ? "SUNSET" : card.poster.mark === "kumasi" ? "KUMASI" : card.poster.mark === "beach" ? "BEACH" : "JAM";
  return (
    <span className={`ac-poster ac-mark-${card.poster.mark}`} aria-hidden="true">
      {label === "SUNSET" ? (
        <>
          SUN
          <br />
          SET
        </>
      ) : (
        label
      )}
    </span>
  );
}

function Heart() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M12 19s-7-4.4-7-8.2A3.6 3.6 0 0 1 12 8a3.6 3.6 0 0 1 7 2.8C19 14.6 12 19 12 19Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Bell() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M6 16h12l-1.2-2.2V10a4.8 4.8 0 0 0-9.6 0v3.8L6 16Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10 16a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
