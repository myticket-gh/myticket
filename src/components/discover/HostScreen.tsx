"use client";

import { useState } from "react";

import { EventList } from "@/components/discover/EventCard";
import type { HostProfile } from "@/lib/discover/types";

export function HostScreen({ host, preview }: { host: HostProfile; preview: boolean }) {
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [menu, setMenu] = useState(false);
  const events = tab === "upcoming" ? host.upcoming : host.past;

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: host.name, url });
      } catch {
        return;
      }
      return;
    }
    await navigator.clipboard?.writeText(url);
  }

  return (
    <main className="dsc-page ds-host" data-preview={preview ? "true" : undefined} data-screen="b10">
      <div className="ds-top">
        <a className="ds-icon" href={preview ? "/preview/g1/b11" : "/"} aria-label="Back">
          <BackIcon />
        </a>
        <button type="button" className="ds-icon" aria-label="More" aria-expanded={menu} onClick={() => setMenu((open) => !open)}>
          <DotsIcon />
        </button>
      </div>
      {menu ? (
        <div className="ds-menu">
          <button type="button" onClick={share}>
            Share profile
          </button>
          <a href="/report">Report host</a>
        </div>
      ) : null}
      <div className="ds-host-id">
        <span className="ds-avatar" aria-hidden="true">
          {host.initial}
        </span>
        <div>
          <h1>{host.name}</h1>
          <p>
            {host.place} · hosting since {host.since}
          </p>
        </div>
      </div>
      <p className="ds-host-meta">
        <span>
          <strong>{host.upcoming.length + host.past.length}</strong> events
        </span>
        {host.verified ? (
          <span className="ds-badge ds-badge-free">
            <ShieldIcon />
            Verified
          </span>
        ) : null}
      </p>
      <p className="ds-bio">{host.bio}</p>
      <div className="ds-share-row">
        <button type="button" className="ds-share" onClick={share}>
          <ShareIcon />
          Share profile
        </button>
        <button type="button" className="ds-icon" aria-label="Share profile" onClick={share}>
          <ShareIcon />
        </button>
      </div>
      <div className="ds-tabs" role="tablist" aria-label="Host events">
        <button type="button" role="tab" aria-selected={tab === "upcoming"} onClick={() => setTab("upcoming")}>
          Upcoming · {host.upcoming.length}
        </button>
        <button type="button" role="tab" aria-selected={tab === "past"} onClick={() => setTab("past")}>
          Past · {host.past.length}
        </button>
      </div>
      <p className="ds-fees">Prices include all fees.</p>
      <EventList events={events} poster={64} />
      <p className="ds-host-actions">
        <a href="/report">
          <FlagIcon />
          Report host
        </a>
        <button type="button">
          <BlockIcon />
          Block
        </button>
        <span className="ds-ph">{host.handle} placeholder</span>
      </p>
    </main>
  );
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 21V4M6 4h11l-2 4 2 4H6" />
    </svg>
  );
}

function BlockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M7 7l10 10" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l7 3v5c0 4.5-2.8 7.6-7 9-4.2-1.4-7-4.5-7-9V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 15V4M8 8l4-4 4 4M5 14v5h14v-5" />
    </svg>
  );
}
