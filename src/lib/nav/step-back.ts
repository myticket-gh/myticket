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

/** Installs history tracking once per document. Safe to call repeatedly. */
export function installStepBackTracking() {
  if (typeof window === "undefined") return;
  const history = window.history as PatchedHistory;
  if (history.__mtStepBack) return;
  history.__mtStepBack = true;

  sessionId = newSessionId();
  try {
    window.sessionStorage.removeItem("myticket:nav-depth");
  } catch {
    // The legacy counter is unused; blocked storage does not affect navigation.
  }

  const originalPush = history.pushState;
  const originalReplace = history.replaceState;

  // A full page load starts a new session at this entry.
  originalReplace.call(history, stamped(history.state, 0), "");

  history.pushState = function patchedPushState(data: unknown, unused: string, url?: string | URL | null) {
    const step = currentStep() + 1;
    const result = originalPush.call(this, stamped(data, step), unused, url);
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

  const onTraversal = () => {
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
