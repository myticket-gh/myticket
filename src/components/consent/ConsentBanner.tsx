"use client";

import { usePathname } from "next/navigation";

import { isSecretTicketPath } from "@/lib/analytics/sanitize-url";

import { useAnalytics } from "./AnalyticsProvider";
import "./consent.css";

export function ConsentBanner() {
  const pathname = usePathname() ?? "";
  const { consent, ready, setConsent } = useAnalytics();
  if (!ready || consent !== "unknown" || isSecretTicketPath(pathname)) return null;

  return (
    <div className="mt-consent" role="dialog" aria-label="Privacy choices">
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
