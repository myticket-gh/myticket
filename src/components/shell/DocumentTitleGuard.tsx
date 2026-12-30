"use client";

import { useEffect } from "react";

const FALLBACK_ATTR = "data-title-fallback";

/**
 * Next.js can drop the hoisted <title> (and other metadata) for a few hundred
 * milliseconds during a client-side navigation, which leaves the document
 * without a title. Keep the last real title in place until the router puts the
 * new one back, then remove the stand-in so there is never a duplicate.
 */
export function DocumentTitleGuard() {
  useEffect(() => {
    let lastTitle = document.title.trim() || "My Ticket";
    const sync = () => {
      const titles = [...document.querySelectorAll("title")];
      const owned = titles.filter((node) => !node.hasAttribute(FALLBACK_ATTR));
      const fallback = titles.find((node) => node.hasAttribute(FALLBACK_ATTR));
      const real = owned.find((node) => (node.textContent ?? "").trim().length > 0);
      if (real) {
        lastTitle = (real.textContent ?? "").trim();
        fallback?.remove();
        return;
      }
      if (owned.length > 0) return;
      if (fallback) {
        if (!(fallback.textContent ?? "").trim()) fallback.textContent = lastTitle;
        return;
      }
      const node = document.createElement("title");
      node.setAttribute(FALLBACK_ATTR, "");
      node.textContent = lastTitle;
      document.head.appendChild(node);
    };

    sync();
    // Run synchronously so the stand-in is in place before the removal is observable.
    const observer = new MutationObserver(sync);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);

  return null;
}
