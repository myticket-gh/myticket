"use client";

import { useEffect, useState } from "react";

import { SiteLink } from "@/components/shell/SiteLink";

export function HomeOffline({ forced = false }: { forced?: boolean }) {
  const [offline, setOffline] = useState(forced);

  useEffect(() => {
    if (forced) return;
    const sync = () => setOffline(navigator.onLine === false);
    sync();
    window.addEventListener("offline", sync);
    window.addEventListener("online", sync);
    return () => {
      window.removeEventListener("offline", sync);
      window.removeEventListener("online", sync);
    };
  }, [forced]);

  if (!offline) return null;

  return (
    <div className="ds-home-banner">
      <OfflineBanner forced />
    </div>
  );
}

export function OfflineBanner({ forced = false }: { forced?: boolean }) {
  const [offline, setOffline] = useState(forced);

  useEffect(() => {
    if (forced) return;
    const sync = () => setOffline(navigator.onLine === false);
    sync();
    window.addEventListener("offline", sync);
    window.addEventListener("online", sync);
    return () => {
      window.removeEventListener("offline", sync);
      window.removeEventListener("online", sync);
    };
  }, [forced]);

  if (!offline) return null;

  return (
    <div className="ds-banner" role="status">
      <WifiOffIcon />
      <p>
        <strong>You&apos;re offline.</strong> Your saved tickets still work.
      </p>
      <SiteLink href="/tickets">My tickets</SiteLink>
    </div>
  );
}

function WifiOffIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 8.5a12 12 0 0 1 16 0M7 12a8 8 0 0 1 10 0M10 15.5a4 4 0 0 1 4 0" />
      <path d="M4 4l16 16" />
      <circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}
