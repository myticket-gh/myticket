"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const STACK_KEY = "myticket-route-stack";
const FLAG_KEY = "myticket-route-back";

type Entry = { path: string; y: number };

function readStack(): Entry[] {
  try {
    const raw = sessionStorage.getItem(STACK_KEY);
    const parsed = raw ? (JSON.parse(raw) as Entry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStack(stack: Entry[]) {
  try {
    sessionStorage.setItem(STACK_KEY, JSON.stringify(stack.slice(-40)));
  } catch {
    /* Storage can be unavailable; Back then falls back to the parent link. */
  }
}

function takeFlag(): boolean {
  try {
    const flag = sessionStorage.getItem(FLAG_KEY);
    sessionStorage.removeItem(FLAG_KEY);
    if (!flag) return false;
    const at = Number(flag);
    return Number.isFinite(at) && Date.now() - at < 5000;
  } catch {
    return false;
  }
}

function setFlag() {
  try {
    sessionStorage.setItem(FLAG_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

/**
 * Wave 5D: Back controls reverse in-app navigation one step at a time.
 * Pages opened fresh start at the top; going Back restores the earlier scroll spot.
 */
export function RouteBehavior({ fallback }: { fallback: string }) {
  const pathname = usePathname();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const here = pathname + window.location.search;
    // Re-running the effect for the same page must not yank the user back to the top.
    if (handled.current === here) return;
    handled.current = here;
    const stack = readStack();
    // Pages outside this wave (home, gate-scanner, ...) never mount this tracker.
    // Record the same-origin page that loaded just before a full navigation.
    try {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const ref = document.referrer ? new URL(document.referrer) : null;
      const marker = "myticket-route-nav:" + here + ":" + String(performance.timeOrigin);
      if (nav && ref && ref.origin === window.location.origin && !sessionStorage.getItem(marker)) {
        sessionStorage.setItem(marker, "1");
        const refPath = ref.pathname + ref.search;
        const top = stack[stack.length - 1];
        if (refPath !== here && (!top || top.path !== refPath) && nav.type !== "back_forward") {
          stack.push({ path: refPath, y: 0 });
        }
      }
    } catch {
      /* ignore */
    }
    const goingBack = takeFlag();
    const top = stack[stack.length - 1];
    let restore: number | null = null;

    if (goingBack) {
      const index = stack.map((entry) => entry.path).lastIndexOf(here);
      if (index >= 0) {
        restore = stack[index]?.y ?? 0;
        stack.length = index + 1;
      } else {
        stack.push({ path: here, y: 0 });
        restore = 0;
      }
    } else if (!top || top.path !== here) {
      const previous = stack.length >= 2 ? stack[stack.length - 2] : undefined;
      if (previous && previous.path === here) {
        // Browser Back/Forward button.
        restore = previous.y;
        stack.pop();
      } else {
        stack.push({ path: here, y: 0 });
      }
    }
    writeStack(stack);

    if (window.location.hash) return;
    const target = restore ?? 0;
    window.scrollTo(0, target);
    const frame = requestAnimationFrame(() => window.scrollTo(0, target));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const stack = readStack();
        const top = stack[stack.length - 1];
        if (top) {
          top.y = window.scrollY;
          writeStack(stack);
        }
      });
    };
    const onPop = () => setFlag();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPop);

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const control = (event.target as Element | null)?.closest?.('[aria-label="Back"], [data-step-back]');
      if (!control) return;
      const stack = readStack();
      event.preventDefault();
      event.stopPropagation();
      // A fresh tab starts at history.length 2 here; each earlier page adds one.
      const hasEarlierPage = stack.length > 1 || window.history.length > 2;
      if (hasEarlierPage) {
        setFlag();
        window.history.back();
        return;
      }
      const href = control instanceof HTMLAnchorElement ? control.getAttribute("href") : null;
      const dest = href && href !== "/" && !href.startsWith("/?") ? href : fallback;
      window.location.assign(dest);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("click", onClick, true);
    };
  }, [fallback]);

  return null;
}
