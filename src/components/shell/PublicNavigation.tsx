"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { installStepBackTracking, lastNavigationTransition } from "@/lib/nav/step-back";

/**
 * Tracks in-app history steps for Back buttons and makes every forward
 * navigation open at the top of the page. Back/forward navigations are left
 * alone, however long they take to render, so the browser restores the
 * previous scroll position.
 */
export function PublicNavigation() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    installStepBackTracking();
  }, []);

  useEffect(() => {
    const previous = lastPath.current;
    lastPath.current = pathname;
    if (previous === null || previous === pathname) return;
    installStepBackTracking();
    const transition = lastNavigationTransition();
    if (transition?.kind === "pop") return;
    if (window.location.hash) return;
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
