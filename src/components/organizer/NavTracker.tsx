"use client";

import { useEffect } from "react";

export const IN_APP_NAV_KEY = "mt_organiser_in_app_nav";

/**
 * Marks this tab session once the user follows a same-site link inside the organiser area.
 * Client-side route changes keep the original document.referrer, so Back uses this marker
 * to know the previous history entry belongs to this site.
 */
export function NavTracker() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      const anchor = target instanceof Element ? target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      try {
        if (new URL(anchor.href, window.location.href).origin !== window.location.origin) return;
        window.sessionStorage.setItem(IN_APP_NAV_KEY, "1");
      } catch {
        // Unparsable href or blocked storage: Back falls back to the referrer check.
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
