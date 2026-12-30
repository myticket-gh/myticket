"use client";

import { useState } from "react";
import Link from "next/link";

export function PublishSuccess({
  publicHref,
  publicUrl,
  whatsappHref,
}: {
  publicHref: string;
  publicUrl: string;
  whatsappHref: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="og-live-card" aria-labelledby="og-live-title">
      <h2 id="og-live-title">Your event is live!</h2>
      <p>Share the link so guests can find it and buy tickets.</p>
      <div className="og-live-actions">
        <Link className="og-live-primary" href={publicHref}>
          View live event
        </Link>
        <button className="og-live-secondary" type="button" onClick={() => void copyLink()}>
          {copied ? "Link copied" : "Copy event link"}
        </button>
        <a className="og-live-secondary" href={whatsappHref} target="_blank" rel="noopener noreferrer">
          Share on WhatsApp
        </a>
      </div>
      <p className="og-live-url">{publicUrl}</p>
    </section>
  );
}
