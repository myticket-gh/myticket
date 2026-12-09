"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { isSecretTicketPath } from "@/lib/analytics/sanitize-url";

import { useAnalytics } from "./AnalyticsProvider";
import "./consent.css";

const RESERVE = "--mt-consent-reserve";

export function ConsentBanner() {
  const pathname = usePathname() ?? "";
  const { consent, ready, setConsent } = useAnalytics();
  const banner = useRef<HTMLDivElement>(null);
  const showing = ready && consent === "unknown" && !isSecretTicketPath(pathname);

  useLayoutEffect(() => {
    const node = banner.current;
    if (!showing || !node) {
      document.documentElement.style.removeProperty(RESERVE);
      return;
    }
    const apply = () => {
      const bottom = Number.parseFloat(getComputedStyle(node).bottom);
      const offset = Number.isFinite(bottom) ? bottom : 0;
      const height = node.getBoundingClientRect().height;
      document.documentElement.style.setProperty(RESERVE, `${height + offset}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
      document.documentElement.style.removeProperty(RESERVE);
    };
  }, [showing]);

  if (!showing) return null;

  return (
    <div ref={banner} className="mt-consent" role="dialog" aria-label="Privacy choices">
      <p>
        <span className="mt-consent-short">Help us improve with analytics?</span>
        <span className="mt-consent-full">We use analytics to improve My Ticket. No personal details leave your device without consent.</span>
      </p>
      <div className="mt-consent-actions">
        <button type="button" className="mt-consent-btn" onClick={() => setConsent("declined")}>
          Essential only
        </button>
        <button type="button" className="mt-consent-btn mt-consent-allow" onClick={() => setConsent("granted")}>
          Allow analytics
        </button>
      </div>
    </div>
  );
}
