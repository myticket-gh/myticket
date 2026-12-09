"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";

export function ShareActions({ title, slug }: { title: string; slug: string }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [url, setUrl] = useState(`https://myticket.gh/e/${slug}`);

  useEffect(() => {
    setUrl(`${window.location.origin}/e/${slug}`);
    setCanShare(typeof navigator.share === "function");
  }, [slug]);

  const text = `${title} ${url}`;

  return (
    <div className="ev-actions">
      <a className="sc-btn sc-btn-secondary" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>
        WhatsApp
      </a>
      <Button
        variant="secondary"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => setCopied(true));
        }}
      >
        Copy link
      </Button>
      {canShare ? (
        <Button variant="secondary" onClick={() => void navigator.share({ title, url, text })}>
          Share
        </Button>
      ) : null}
      {copied ? (
        <p className="ev-muted" role="status">
          Link copied.
        </p>
      ) : null}
    </div>
  );
}
