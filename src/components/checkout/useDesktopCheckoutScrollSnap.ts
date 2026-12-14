"use client";

import { useLayoutEffect, useRef } from "react";

import {
  maxHeightForContentEdge,
  pickSnapContentEdge,
  readSnapBlocks,
  scrollContentEdge,
} from "@/lib/checkout/desktop-scroll-snap";

type Args = {
  enabled: boolean;
  scrollRef: React.RefObject<HTMLElement | null>;
  actionRef: React.RefObject<HTMLElement | null>;
  mainRef: React.RefObject<HTMLElement | null>;
};

export function useDesktopCheckoutScrollSnap({ enabled, scrollRef, actionRef, mainRef }: Args) {
  const frameRef = useRef(0);

  useLayoutEffect(() => {
    if (!enabled) return;
    const scroll = scrollRef.current;
    const action = actionRef.current;
    const main = mainRef.current;
    if (!scroll || !action || !main) return;

    const media = window.matchMedia("(min-width: 768px)");

    const apply = () => {
      if (!media.matches) {
        scroll.style.maxHeight = "";
        return;
      }

      scroll.style.maxHeight = "";
      const blocks = readSnapBlocks(scroll);
      const edge = scrollContentEdge(scroll);
      const fits = scroll.scrollHeight <= scroll.clientHeight + 1;
      const wantEdge = pickSnapContentEdge(blocks, edge, fits);

      if (wantEdge == null) {
        scroll.style.maxHeight = "";
        return;
      }

      const maxH = maxHeightForContentEdge(scroll, wantEdge);
      scroll.style.maxHeight = maxH > 0 ? `${maxH}px` : "";
    };

    const schedule = () => {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = window.requestAnimationFrame(() => {
        apply();
        window.requestAnimationFrame(apply);
      });
    };

    schedule();

    const ro = new ResizeObserver(schedule);
    ro.observe(main);
    ro.observe(scroll);
    ro.observe(action);

    const mo = new MutationObserver(schedule);
    mo.observe(scroll, { childList: true, subtree: true, attributes: true, characterData: true });

    window.addEventListener("resize", schedule);
    return () => {
      window.cancelAnimationFrame(frameRef.current);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", schedule);
      scroll.style.maxHeight = "";
    };
  }, [enabled, scrollRef, actionRef, mainRef]);
}