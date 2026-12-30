"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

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
    const sameOriginReferrer = (() => {
      try {
        return document.referrer !== "" && new URL(document.referrer).origin === window.location.origin;
      } catch {
        return false;
      }
    })();
    if (window.history.length > 1 && (sameOriginReferrer || window.history.state != null)) {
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
