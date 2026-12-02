"use client";

import { usePathname } from "next/navigation";

import { isSecretTicketPath } from "@/lib/analytics/sanitize-url";

import { useAnalytics } from "./AnalyticsProvider";

export function ConsentBanner() {
  const pathname = usePathname() ?? "";
  const { consent, ready, setConsent } = useAnalytics();
  if (!ready || consent !== "unknown" || isSecretTicketPath(pathname)) return null;

  return (
    <div
      role="dialog"
      aria-label="Privacy choices"
      style={{
        position: "fixed",
        left: 16,
        right: 16,
        bottom: "calc(88px + env(safe-area-inset-bottom))",
        padding: 16,
        background: "var(--ink)",
        color: "var(--paper)",
        borderRadius: "var(--r-md)",
        zIndex: 30,
        fontSize: 15,
      }}
    >
      <p style={{ margin: "0 0 12px" }}>
        We use analytics to improve My Ticket. No personal details leave your device without
        consent.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-quiet" onClick={() => setConsent("declined")}>
          Essential only
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setConsent("granted")}>
          Allow analytics
        </button>
      </div>
    </div>
  );
}