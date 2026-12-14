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
  const applyGenRef = useRef(0);

  useLayoutEffect(() => {
    if (!enabled) return;
    const scroll = scrollRef.current;
    const action = actionRef.current;
    const main = mainRef.current;
    if (!scroll || !action || !main) return;

    const media = window.matchMedia("(min-width: 768px)");

    const schedule = () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(apply);
    };

    const ro = new ResizeObserver(schedule);

    const apply = () => {
      const gen = ++applyGenRef.current;
      scroll.dataset.snapReady = "false";
      ro.disconnect();

      try {
        if (!media.matches) {
          if (lastMaxRef.current !== "") {
            scroll.style.maxHeight = "";
            lastMaxRef.current = "";
          }
          if (gen === applyGenRef.current) scroll.dataset.snapReady = "true";
          return;
        }

        const savedScroll = scroll.scrollTop;
        let next = lastMaxRef.current;
        try {
          scroll.scrollTop = 0;
          scroll.style.maxHeight = "";
          const naturalClient = scroll.clientHeight;
          const contentScrollHeight = scroll.scrollHeight;
          const segments = readSnapSegments(scroll);
          const nextPx = computeSnapMaxHeightPx(scroll, naturalClient, contentScrollHeight, segments);
          next = nextPx == null ? "" : `${nextPx}px`;
        } finally {
          if (gen === applyGenRef.current) scroll.scrollTop = savedScroll;
        }

        if (gen !== applyGenRef.current) {
          if (scroll.style.maxHeight !== lastMaxRef.current) scroll.style.maxHeight = lastMaxRef.current;
          return;
        }

        if (next === lastMaxRef.current) {
          if (scroll.style.maxHeight !== next) scroll.style.maxHeight = next;
          scroll.dataset.snapReady = "true";
          return;
        }

        lastMaxRef.current = next;
        if (scroll.style.maxHeight !== next) scroll.style.maxHeight = next;
        scroll.dataset.snapReady = "true";
      } finally {
        ro.observe(main);
        ro.observe(action);
      }
    };

    schedule();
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