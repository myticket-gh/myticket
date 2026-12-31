"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

const NAV_KEY = "mt_organiser_in_app_nav";

function cameFromThisSite(): boolean {
  try {
    if (document.referrer !== "" && new URL(document.referrer).origin === window.location.origin) return true;
  } catch {
    // Ignore an unparsable referrer.
  }
  try {
    return window.sessionStorage.getItem(NAV_KEY) === "1";
  } catch {
    return false;
  }
}

/** Back follows the previous in-app step. Home stays a separate link to /. */
export function FlowBack({
  fallback,
  className,
  children,
  ariaLabel = "Back",
}: {
  fallback: string;
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (window.history.length > 1 && cameFromThisSite()) {
      event.preventDefault();
      window.history.back();
    }
  }

  return (
    <Link className={className} href={fallback === "/" ? "/events" : fallback} aria-label={ariaLabel} onClick={onClick}>
      {children}
    </Link>
  );
}
