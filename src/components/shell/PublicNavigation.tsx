"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { installStepBackTracking } from "@/lib/nav/step-back";

/**
 * Tracks in-app history depth for step-by-step Back buttons and makes every
 * forward navigation open at the top of the page. Back/forward navigations are
 * left alone so the browser can restore the previous scroll position.
 */
export function PublicNavigation() {
  const pathname = usePathname();
  const poppedAt = useRef(0);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    installStepBackTracking();
    const onPopState = () => {
      poppedAt.current = Date.now();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const previous = lastPath.current;
    lastPath.current = pathname;
    if (previous === null || previous === pathname) return;
    if (poppedAt.current && Date.now() - poppedAt.current < 2000) {
      poppedAt.current = 0;
      return;
    }
    if (window.location.hash) return;
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
