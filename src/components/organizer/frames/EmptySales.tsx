"use client";

import { useState } from "react";

import { formatCedis } from "@/lib/fees/quote";

import { BackButton, OrganiserShell } from "./Shell";

export function EmptySales({
  title,
  when,
  sold,
  capacity,
  path,
  backHref,
  organiserName,
  posterHref,
  framed,
}: {
  title: string;
  when: string;
  sold: number;
  capacity: number;
  path: string;
  backHref: string;
  organiserName: string;
  posterHref: string;
  framed: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const shareUrl = `https://myticket.gh${path}`;

  async function copy() {
    const url = typeof window === "undefined" ? shareUrl : `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function share() {
    const url = typeof window === "undefined" ? shareUrl : `${window.location.origin}${path}`;
    const text = `Join me at ${title}. ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  const body = (
    <>
      {framed ? (
        <div className="og-bar">
          <BackButton href={backHref} />
          <h1>{title}</h1>
          <span />
        </div>
      ) : null}
      <p className="og-sales-kicker">{when}</p>
      <p className="og-sales-kicker">Ticket sales</p>
      <p className="og-sales-figure">{formatCedis(sold)}</p>
      <div className="og-rule" />
      <p className="og-sold">
        <strong>{sold}</strong> of {capacity} sold
      </p>
      <section className="og-empty" aria-labelledby="og-empty-title">
        <ShareIcon />
        <h2 id="og-empty-title">No sales yet</h2>
        <p>Most tickets sell after people see the link. Share it on WhatsApp and Instagram.</p>
        <div className="og-stack">
          <button className="og-wa" type="button" onClick={share}>
            <ChatIcon /> Share on WhatsApp
          </button>
          <button className="og-soft" type="button" onClick={() => void copy()}>
            <CopyIcon /> Copy event link
          </button>
          <a className="og-soft" href={posterHref}>
            <DownMini /> Get QR poster
          </a>
        </div>
        {copied ? (
          <p className="og-status" role="status">
            Link copied.
          </p>
        ) : null}
      </section>
    </>
  );

  if (!framed) return <div className="og-embed">{body}</div>;
  return (
    <OrganiserShell organiserName={organiserName} viewHref={path}>
      {body}
    </OrganiserShell>
  );
}

function ShareIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v10M8 8l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 14v4a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 16.5 4 20l3.8-1.2A8 8 0 1 0 6 16.5Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M5 15V5h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function DownMini() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M19 12l-7 7-7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
