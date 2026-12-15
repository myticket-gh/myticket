import type { ReactNode } from "react";

import { BackIcon, HelpIcon } from "./icons";

export type TicketAction = { label: string; href?: string; onClick?: () => void };

export type TicketPoster = "ember" | "gold" | "forest";

export type TicketCard = { title: string; meta: string; dimmed?: boolean; href?: string; poster?: TicketPoster };

export function TicketStateView({
  screen,
  bar = "Ticket",
  cards,
  badge,
  tone = "sand",
  headline,
  body,
  primary,
  secondary,
  note,
  tabs,
}: {
  screen: string;
  bar?: string;
  cards: TicketCard[];
  badge?: string;
  tone?: "sand" | "gold" | "red";
  headline?: string;
  body?: string;
  primary?: TicketAction;
  secondary?: TicketAction;
  note?: ReactNode;
  tabs?: ReactNode;
}) {
  return (
    <div className="tk-page" data-buyer-screen={screen}>
      <div className="tk-bar">
        <button type="button" aria-label="Back" onClick={() => historyBack()}>
          <BackIcon />
        </button>
        <p>{bar}</p>
        <span className="pass-top-gap" />
      </div>
      <div className="tk-body">
        {tabs}
        <div className="tk-stack">
          {cards.map((card) => {
            const inner = (
              <>
                <span className={card.poster === "gold" || card.poster === "forest" ? `cf-thumb cf-thumb-${card.poster}` : "cf-thumb"} aria-hidden="true">
                  <span className="cf-thumb-a" />
                  <span className="cf-thumb-b" />
                </span>
                <span>
                  <span className="cf-card-title">{card.title}</span>
                  <span className="cf-card-meta">{card.meta}</span>
                </span>
              </>
            );
            return card.href ? (
              <a key={card.title} className={card.dimmed ? "tk-row tk-dim" : "tk-row"} href={card.href}>
                {inner}
              </a>
            ) : (
              <div key={card.title} className={card.dimmed ? "tk-row tk-dim" : "tk-row"}>
                {inner}
              </div>
            );
          })}
        </div>
        {badge ? <span className={tone === "sand" ? "tk-badge" : `tk-badge tk-badge-${tone}`}>{badge}</span> : null}
        {headline ? <h1 className="tk-h">{headline}</h1> : null}
        {body ? <p className="tk-copy">{body}</p> : null}
        {primary ? <Action className="cf-btn cf-btn-primary" action={primary} /> : null}
        {secondary ? <Action className="cf-btn cf-btn-quiet" action={secondary} /> : null}
        {note ? <p className="tk-note">{note}</p> : null}
        {screen === "tk5" ? null : (
          <p className="tk-help">
            <HelpIcon />
            <span>
              Need help? <a href="/help">Help centre</a>
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

function Action({ action, className }: { action: TicketAction; className: string }) {
  if (action.href) {
    return (
      <a className={className} href={action.href}>
        {action.label}
      </a>
    );
  }
  return (
    <button type="button" className={className} onClick={action.onClick}>
      {action.label}
    </button>
  );
}

function historyBack() {
  if (typeof window === "undefined") return;
  if (window.history.length > 1) window.history.back();
  else window.location.assign("/find");
}
