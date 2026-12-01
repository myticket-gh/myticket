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

import { shouldCaptureAnalytics, type ConsentState } from "@/lib/analytics/consent";
import { initPostHog, trackPageview } from "@/lib/analytics/posthog";
import { initSentry } from "@/lib/analytics/sentry";

const STORAGE_KEY = "myticket_consent";

type Ctx = {
  consent: ConsentState;
  setConsent: (v: ConsentState) => void;
};

const AnalyticsContext = createContext<Ctx | null>(null);

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const [consent, setConsentState] = useState<ConsentState>("unknown");

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "granted" || stored === "declined") {
      setConsentState(stored);
    }
  }, []);

  const setConsent = useCallback((v: ConsentState) => {
    setConsentState(v);
    if (v === "granted" || v === "declined") {
      localStorage.setItem(STORAGE_KEY, v);
    }
  }, []);

  useEffect(() => {
    if (!shouldCaptureAnalytics(consent)) return;
    initPostHog();
    initSentry();
    trackPageview(window.location.href);
  }, [consent]);

  const value = useMemo(() => ({ consent, setConsent }), [consent, setConsent]);

  return <AnalyticsContext.Provider value={value}>{children}</AnalyticsContext.Provider>;
}

export function useAnalytics() {
  const ctx = useContext(AnalyticsContext);
  if (!ctx) throw new Error("useAnalytics outside provider");
  return ctx;
}