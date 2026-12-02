"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

import { shouldCaptureAnalytics, type ConsentState } from "@/lib/analytics/consent";
import { isSecretTicketPath, noteTicketPage, ticketPageSeen } from "@/lib/analytics/sanitize-url";
import { initPostHog, neutralizeAnalytics, trackPageview } from "@/lib/analytics/posthog";
import { initSentry } from "@/lib/analytics/sentry";

const STORAGE_KEY = "myticket_consent";

type Ctx = {
  consent: ConsentState;
  ready: boolean;
  setConsent: (v: ConsentState) => void;
};

const AnalyticsContext = createContext<Ctx | null>(null);

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const [consent, setConsentState] = useState<ConsentState>("unknown");
  const [ready, setReady] = useState(false);
  const pathname = usePathname() ?? "";

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "granted" || stored === "declined") {
      setConsentState(stored);
    }
    setReady(true);
  }, []);

  const setConsent = useCallback((v: ConsentState) => {
    setConsentState(v);
    if (v === "granted" || v === "declined") {
      localStorage.setItem(STORAGE_KEY, v);
    }
  }, []);

  useEffect(() => {
    noteTicketPage(pathname);
    if (ticketPageSeen()) {
      neutralizeAnalytics();
      return;
    }
    if (!shouldCaptureAnalytics(consent) || isSecretTicketPath(pathname)) return;
    initPostHog();
    initSentry();
    trackPageview(window.location.href, document.referrer);
  }, [consent, pathname]);

  const value = useMemo(() => ({ consent, ready, setConsent }), [consent, ready, setConsent]);

  return <AnalyticsContext.Provider value={value}>{children}</AnalyticsContext.Provider>;
}

export function useAnalytics() {
  const ctx = useContext(AnalyticsContext);
  if (!ctx) throw new Error("useAnalytics outside provider");
  return ctx;
}