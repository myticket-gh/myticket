/**
 * Deterministic step-by-step Back for public/buyer pages.
 *
 * Every history entry carries its own navigation session and step. The current
 * entry is the only source of truth, so nothing is inherited from another entry
 * or from an earlier visit. Next.js fields (__NA, __PRIVATE_NEXTJS_INTERNALS_TREE)
 * are always preserved.
 */
type HistoryData = Record<string, unknown>;
type PatchedHistory = History & { __mtStepBack?: boolean };

export type NavigationTransition = {
  kind: "push" | "pop" | "replace";
  pathname: string;
  step: number;
};

let sessionId = "";
let transition: NavigationTransition | null = null;
let backPending = false;

function asData(value: unknown): HistoryData {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as HistoryData) : {};
}

function currentData(): HistoryData {
  return asData(window.history.state);
}

function newSessionId(): string {
  if (typeof window.crypto?.randomUUID === "function") return window.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function stamped(data: unknown, step: number): HistoryData {
  return { ...asData(data), __mtNavSession: sessionId, __mtStep: step };
}

/** Step of the current history entry; 0 when the entry does not belong to this document's session. */
export function currentStep(): number {
  const data = currentData();
  const step = data.__mtStep;
  return data.__mtNavSession === sessionId && typeof step === "number" && Number.isInteger(step) && step >= 0 ? step : 0;
}

/** The most recent history transition. It stays until another navigation replaces it. */
export function lastNavigationTransition(): NavigationTransition | null {
  return transition;
}

const TRANSFER_KEY = "myticket:nav-transfer";
const TRANSFER_TTL = 60_000;

type Transfer = {
  session: string;
  step: number;
  destination: string;
  time: number;
};

function validStep(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function consumeTransfer(): Transfer | null {
  try {
    const raw = window.sessionStorage.getItem(TRANSFER_KEY);
    window.sessionStorage.removeItem(TRANSFER_KEY);
    if (!raw) return null;
    const value = asData(JSON.parse(raw));
    if (
      typeof value.session === "string" &&
      value.session.length > 0 &&
      validStep(value.step) &&
      typeof value.destination === "string" &&
      typeof value.time === "number" &&
      Date.now() - value.time >= 0 &&
      Date.now() - value.time <= TRANSFER_TTL
    ) {
      return value as Transfer;
    }
  } catch {
    // Blocked storage or invalid data: start a new session.
  }
  return null;
}

function navigationType(): string | undefined {
  try {
    const entry = window.performance?.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
    return entry?.type;
  } catch {
    return undefined;
  }
}

/** Installs history tracking once per document. Safe to call repeatedly. */
export function installStepBackTracking() {
  if (typeof window === "undefined") return;
  const history = window.history as PatchedHistory;
  if (history.__mtStepBack) return;
  history.__mtStepBack = true;

  sessionId = newSessionId();
  const transfer = consumeTransfer();
  const loadedBy = navigationType();
  let initialStep = 0;

  // Next.js falls back to a full document load when a client navigation fails,
  // and links followed before hydration also load a new document.
  if (loadedBy === "back_forward") {
    const data = currentData();
    if (typeof data.__mtNavSession === "string" && data.__mtNavSession.length > 0 && validStep(data.__mtStep)) {
      sessionId = data.__mtNavSession;
      initialStep = data.__mtStep;
    }
  } else if (loadedBy === "navigate" && transfer && transfer.destination === window.location.pathname) {
    sessionId = transfer.session;
    initialStep = transfer.step;
  }
  try {
    window.sessionStorage.removeItem("myticket:nav-depth");
  } catch {
    // The legacy counter is unused; blocked storage does not affect navigation.
  }

  const originalPush = history.pushState;
  const originalReplace = history.replaceState;

  originalReplace.call(history, stamped(history.state, initialStep), "");

  let pendingLink: { destination: string; replacement: boolean } | null = null;

  history.pushState = function patchedPushState(data: unknown, unused: string, url?: string | URL | null) {
    const step = currentStep() + 1;
    const result = originalPush.call(this, stamped(data, step), unused, url);
    pendingLink = null;
    backPending = false;
    transition = { kind: "push", pathname: window.location.pathname, step };
    return result;
  };

  history.replaceState = function patchedReplaceState(data: unknown, unused: string, url?: string | URL | null) {
    const step = currentStep();
    const previousPath = window.location.pathname;
    const result = originalReplace.call(this, stamped(data, step), unused, url);
    const pathname = window.location.pathname;
    // Next rewrites the entry after a traversal; keep the traversal as the recorded transition.
    if (pathname !== previousPath && !(transition?.kind === "pop" && transition.pathname === pathname)) {
      transition = { kind: "replace", pathname, step };
    }
    return result;
  };

  window.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target as Element | null;
    const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
    pendingLink = null;
    if (!anchor || anchor.hasAttribute("download")) return;
    if (anchor.target && anchor.target !== "_self") return;
    if (anchor.matches('[aria-label="Back"], [data-step-back]')) return;
    try {
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      pendingLink = { destination: url.pathname, replacement: false };
    } catch {
      pendingLink = null;
    }
  }, true);

  // Where available, the Navigation API tells a full-page replacement from a push.
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  navigation?.addEventListener?.("navigate", (event) => {
    const nav = event as Event & { navigationType?: string };
    if (!pendingLink) return;
    if (nav.navigationType === "replace") pendingLink.replacement = true;
    else if (nav.navigationType === "push") pendingLink.replacement = false;
  });

  window.addEventListener("pagehide", () => {
    const link = pendingLink;
    pendingLink = null;
    if (!link) return;
    try {
      const step = currentStep();
      const saved: Transfer = {
        session: sessionId,
        step: link.replacement ? step : step + 1,
        destination: link.destination,
        time: Date.now(),
      };
      window.sessionStorage.setItem(TRANSFER_KEY, JSON.stringify(saved));
    } catch {
      // Without storage the next document falls back to a new session.
    }
  });

  const onTraversal = () => {
    pendingLink = null;
    backPending = false;
    transition = { kind: "pop", pathname: window.location.pathname, step: currentStep() };
  };
  window.addEventListener("popstate", onTraversal, true);
  window.addEventListener("pageshow", () => {
    backPending = false;
  });
}

/** True when the current entry has an earlier in-app history entry in this session. */
export function canStepBack(): boolean {
  if (typeof window === "undefined") return false;
  installStepBackTracking();
  return currentStep() > 0 && window.history.length > 1;
}

/** Goes back one in-app step, or opens the fallback when this entry is the start of the session. */
export function stepBackOrFallback(fallback = "/") {
  installStepBackTracking();
  // Ignore a second tap while the first asynchronous traversal is still pending.
  if (backPending) return;
  if (canStepBack()) {
    backPending = true;
    window.history.back();
    return;
  }
  window.location.assign(fallback);
}
