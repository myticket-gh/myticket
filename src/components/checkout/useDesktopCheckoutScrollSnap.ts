"use client";

import { useLayoutEffect, useRef } from "react";

import { computeSnapMaxHeightPx, readSnapSegments } from "@/lib/checkout/desktop-scroll-snap";

type Args = {
  enabled: boolean;
  scrollRef: React.RefObject<HTMLElement | null>;
  actionRef: React.RefObject<HTMLElement | null>;
  mainRef: React.RefObject<HTMLElement | null>;
};

declare global {
  interface Window {
    __myticketCheckoutSnapApplies?: number;
  }
}

function resizeBoxKey(entry: ResizeObserverEntry): string {
  const box = entry.borderBoxSize?.[0];
  if (box) {
    return `${Math.round(box.inlineSize)}x${Math.round(box.blockSize)}`;
  }
  const r = entry.contentRect;
  return `${Math.round(r.width)}x${Math.round(r.height)}`;
}

export function useDesktopCheckoutScrollSnap({ enabled, scrollRef, actionRef, mainRef }: Args) {
  const frameRef = useRef(0);
  const lastMaxRef = useRef<string>("");

  useLayoutEffect(() => {
    if (!enabled) return;
    const scroll = scrollRef.current;
    const action = actionRef.current;
    const main = mainRef.current;
    if (!scroll || !action || !main) return;

    const media = window.matchMedia("(min-width: 768px)");

    let snapReady = false;
    let lastFingerprint = "";
    let lastScrollHeight = scroll.scrollHeight;
    let lastWindowKey = `${window.innerWidth}x${window.innerHeight}`;
    let desktopWatching = false;
    const lastSizes: { main: string; action: string } = { main: "", action: "" };
    let cachedNaturalKey = "";
    let cachedNaturalClient = 0;

    const markApply = () => {
      window.__myticketCheckoutSnapApplies = (window.__myticketCheckoutSnapApplies ?? 0) + 1;
    };

    const fingerprint = () =>
      `${lastSizes.main}|${lastSizes.action}|${scroll.scrollHeight}|${lastWindowKey}|${media.matches}`;

    const setSnapReadyOnce = () => {
      if (snapReady) return;
      scroll.dataset.snapReady = "true";
      snapReady = true;
    };

    const apply = () => {
      if (!media.matches) {
        markApply();
        if (lastMaxRef.current !== "") {
          scroll.style.maxHeight = "";
          lastMaxRef.current = "";
        }
        lastFingerprint = "";
        setSnapReadyOnce();
        return;
      }

      const fp = fingerprint();
      if (fp === lastFingerprint && snapReady) {
        return;
      }

      markApply();

      const layoutKey = `${lastSizes.main}|${lastSizes.action}`;
      const savedScroll = scroll.scrollTop;
      let next = lastMaxRef.current;

      try {
        scroll.scrollTop = 0;

        let naturalClient = cachedNaturalClient;
        let contentScrollHeight = scroll.scrollHeight;
        if (layoutKey !== cachedNaturalKey || naturalClient <= 0) {
          scroll.style.maxHeight = "";
          naturalClient = scroll.clientHeight;
          contentScrollHeight = scroll.scrollHeight;
          cachedNaturalClient = naturalClient;
          cachedNaturalKey = layoutKey;
        }

        const segments = readSnapSegments(scroll);
        const nextPx = computeSnapMaxHeightPx(scroll, naturalClient, contentScrollHeight, segments);
        next = nextPx == null ? "" : `${nextPx}px`;
      } finally {
        scroll.scrollTop = savedScroll;
      }

      lastFingerprint = fp;

      if (next === lastMaxRef.current && scroll.style.maxHeight === next) {
        setSnapReadyOnce();
        return;
      }

      lastMaxRef.current = next;
      if (scroll.style.maxHeight !== next) {
        scroll.style.maxHeight = next;
      }
      setSnapReadyOnce();
    };

    const schedule = () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(apply);
    };

    const onResizeObserved = (entries: ResizeObserverEntry[]) => {
      if (!media.matches) return;
      let changed = false;
      for (const entry of entries) {
        const slot = entry.target === main ? "main" : "action";
        const box = resizeBoxKey(entry);
        if (lastSizes[slot] !== box) {
          lastSizes[slot] = box;
          changed = true;
        }
      }
      if (changed) {
        cachedNaturalKey = "";
        lastFingerprint = "";
        schedule();
      }
    };

    const ro = new ResizeObserver(onResizeObserved);

    const onScrollTreeMutation = () => {
      if (!media.matches) return;
      if (scroll.scrollHeight === lastScrollHeight) return;
      lastScrollHeight = scroll.scrollHeight;
      lastFingerprint = "";
      schedule();
    };

    const mo = new MutationObserver(onScrollTreeMutation);

    const onWindowResize = () => {
      const key = `${window.innerWidth}x${window.innerHeight}`;
      if (key === lastWindowKey) return;
      lastWindowKey = key;
      cachedNaturalKey = "";
      lastFingerprint = "";
      if (media.matches) {
        schedule();
      } else {
        apply();
      }
    };

    const startDesktopWatching = () => {
      if (desktopWatching) return;
      desktopWatching = true;
      lastSizes.main = "";
      lastSizes.action = "";
      lastScrollHeight = scroll.scrollHeight;
      ro.observe(main);
      ro.observe(action);
      mo.observe(scroll, { childList: true, subtree: true, characterData: true });
      window.addEventListener("resize", onWindowResize);
      schedule();
    };

    const stopDesktopWatching = () => {
      if (!desktopWatching) return;
      desktopWatching = false;
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", onWindowResize);
      cachedNaturalKey = "";
      lastFingerprint = "";
    };

    const onMediaChange = () => {
      if (media.matches) {
        startDesktopWatching();
      } else {
        stopDesktopWatching();
        schedule();
      }
    };

    if (media.matches) {
      startDesktopWatching();
    } else {
      lastWindowKey = `${window.innerWidth}x${window.innerHeight}`;
      schedule();
    }

    media.addEventListener("change", onMediaChange);

    return () => {
      cancelAnimationFrame(frameRef.current);
      stopDesktopWatching();
      media.removeEventListener("change", onMediaChange);
      scroll.style.maxHeight = "";
      lastMaxRef.current = "";
      delete scroll.dataset.snapReady;
      delete window.__myticketCheckoutSnapApplies;
    };
  }, [enabled, scrollRef, actionRef, mainRef]);
}