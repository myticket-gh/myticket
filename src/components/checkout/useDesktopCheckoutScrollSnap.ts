"use client";

import { useLayoutEffect, useRef } from "react";

import { computeSnapMaxHeightPx, readSnapSegments } from "@/lib/checkout/desktop-scroll-snap";

type Args = {
  enabled: boolean;
  scrollRef: React.RefObject<HTMLElement | null>;
  actionRef: React.RefObject<HTMLElement | null>;
  mainRef: React.RefObject<HTMLElement | null>;
};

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

    const apply = () => {
      scroll.dataset.snapReady = "false";
      if (!media.matches) {
        if (lastMaxRef.current !== "") {
          scroll.style.maxHeight = "";
          lastMaxRef.current = "";
        }
        scroll.dataset.snapReady = "true";
        return;
      }

      const savedScroll = scroll.scrollTop;
      scroll.scrollTop = 0;
      scroll.style.maxHeight = "";
      const naturalClient = scroll.clientHeight;
      const contentScrollHeight = scroll.scrollHeight;
      const segments = readSnapSegments(scroll);
      scroll.scrollTop = savedScroll;
      const nextPx = computeSnapMaxHeightPx(scroll, naturalClient, contentScrollHeight, segments);
      const next = nextPx == null ? "" : `${nextPx}px`;

      if (lastMaxRef.current === next) {
        if (next !== "") scroll.style.maxHeight = next;
        scroll.dataset.snapReady = "true";
        return;
      }

      const prevNum = lastMaxRef.current ? parseFloat(lastMaxRef.current) : 0;
      const nextNum = next ? parseFloat(next) : 0;
      if (lastMaxRef.current !== "" && next !== "" && Math.abs(prevNum - nextNum) <= 0.5) {
        scroll.style.maxHeight = next;
        lastMaxRef.current = next;
        scroll.dataset.snapReady = "true";
        return;
      }

      scroll.style.maxHeight = next;
      lastMaxRef.current = next;
      scroll.dataset.snapReady = "true";
    };

    const schedule = () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(apply);
    };

    schedule();

    const ro = new ResizeObserver(schedule);
    ro.observe(main);
    ro.observe(action);

    const mo = new MutationObserver(schedule);
    mo.observe(scroll, { childList: true, subtree: true, characterData: true });

    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frameRef.current);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", schedule);
      scroll.style.maxHeight = "";
      lastMaxRef.current = "";
      delete scroll.dataset.snapReady;
    };
  }, [enabled, scrollRef, actionRef, mainRef]);
}