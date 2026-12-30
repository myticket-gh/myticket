"use client";

import Link from "next/link";
import { useState } from "react";

import { Glyph } from "./Glyphs";

export type MyEventRow = {
  href: string;
  title: string;
  when: string;
  amount?: string;
  sold?: string;
  status: "live" | "draft" | "ended";
  thumb: string;
  thumbClass?: string;
  posterUrl?: string | null;
  editHref?: string;
};

type Filter = "all" | "live" | "draft" | "ended";

function EventGroup({ rows, desktopHead }: { rows: MyEventRow[]; desktopHead?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <div className="hb-list">
      {desktopHead ? (
        <div className="hb-desk-only hb-table-head" style={{ padding: "10px 14px 0" }}>
          <span className="hb-sub">Event</span>
          <span className="hb-sub">Date and sales</span>
          <span className="hb-sub">Status</span>
        </div>
      ) : null}
      {rows.map((row) => (
        <Link className="hb-row" href={row.editHref ?? row.href} key={row.title} style={{ padding: "12px 0" }}>
          <span className={`hb-thumb ${row.thumbClass ?? ""}`} aria-hidden="true">
            {row.posterUrl && !row.posterUrl.includes("example-poster") ? (
              <img className="hb-thumb-img" src={row.posterUrl} alt="" />
            ) : (
              row.thumb.split("\n").map((line) => (
                <span key={line}>{line}</span>
              ))
            )}
          </span>
          <span>
            <strong>{row.title}</strong>
            <span className="hb-sub">{row.when}</span>
            {row.status === "live" ? <span className="hb-chip">On sale</span> : null}
            {row.status === "draft" ? <span className="hb-chip is-draft">Draft</span> : null}
            {row.status === "ended" ? <span className="hb-chip is-ended">Ended</span> : null}
          </span>
          <span className="hb-when">{row.when}</span>
          <span className="hb-row-end">
            {row.amount ? <strong>{row.amount}</strong> : null}
            {row.sold ? <span className="hb-sub">{row.sold}</span> : null}
            {row.status === "draft" ? <span className="hb-edit">Continue editing</span> : null}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function EventFilters({ rows, payoutLine }: { rows: MyEventRow[]; payoutLine: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const live = rows.filter((row) => row.status === "live");
  const drafts = rows.filter((row) => row.status === "draft");
  const ended = rows.filter((row) => row.status === "ended");
  const showLive = filter === "all" || filter === "live";
  const showDrafts = filter === "all" || filter === "draft";
  const showEnded = filter === "all" || filter === "ended";
  const tabs: { id: Filter; label: string }[] = [
    { id: "all", label: `All · ${rows.length}` },
    { id: "live", label: "Live" },
    { id: "draft", label: "Drafts" },
    { id: "ended", label: "Ended" },
  ];

  return (
    <>
      {drafts.length ? (
        <section className="hb-drafts" aria-labelledby="my-events-drafts">
          <h2 id="my-events-drafts">Drafts · {drafts.length}</h2>
          <ul>
            {drafts.map((draft) => (
              <li key={draft.href}>
                <span>{draft.title}</span>
                <Link className="hb-btn" href={draft.editHref ?? draft.href}>
                  Continue editing
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="hb-tabs" role="group" aria-label="Event filters">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={filter === tab.id ? "hb-tab is-on" : "hb-tab"}
            type="button"
            aria-pressed={filter === tab.id}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {showDrafts && drafts.length ? <p className="hb-group">DRAFTS</p> : null}
      {showDrafts ? <EventGroup rows={drafts} desktopHead /> : null}
      {showLive && live.length ? <p className="hb-group">LIVE</p> : null}
      {showLive ? <EventGroup rows={live} desktopHead /> : null}
      {showEnded && ended.length ? <p className="hb-group">ENDED</p> : null}
      {showEnded ? <EventGroup rows={ended} desktopHead /> : null}
      <Link className="hb-jump hb-list" href="/organizer/payouts" style={{ marginTop: 16 }}>
        <i>
          <Glyph name="card" />
        </i>
        <span>
          <strong>Payouts</strong>
          <span className="hb-sub">{payoutLine}</span>
        </span>
        <span className="hb-chev" aria-hidden="true">
          ›
        </span>
      </Link>
    </>
  );
}
