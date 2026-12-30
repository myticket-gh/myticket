/**
 * Step-by-step Back for public/buyer pages.
 *
 * Next.js client navigations call history.pushState, so counting those pushes
 * inside this tab tells us whether there is an earlier in-app entry to return
 * to. document.referrer is not reliable (it keeps the first document's
 * referrer across client navigations) and history.length also counts entries
 * from other sites, which could send a visitor off the site.
 */
const DEPTH_KEY = "__mtNavDepth";
const STORE_KEY = "myticket:nav-depth";

type PatchedHistory = History & { __mtStepBack?: boolean };

function readStoredDepth(): number {
  try {
    const value = Number(window.sessionStorage.getItem(STORE_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeStoredDepth(depth: number) {
  try {
    window.sessionStorage.setItem(STORE_KEY, String(depth));
  } catch {
    // Storage can be unavailable (private mode); history.state still carries the depth.
  }
}

function stateDepth(): number | null {
  const state = window.history.state as Record<string, unknown> | null;
  const value = state && typeof state === "object" ? state[DEPTH_KEY] : undefined;
  return typeof value === "number" ? value : null;
}

function currentDepth(): number {
  return stateDepth() ?? readStoredDepth();
}

function withDepth(state: unknown, depth: number): Record<string, unknown> {
  const base = state && typeof state === "object" ? (state as Record<string, unknown>) : {};
  return { ...base, [DEPTH_KEY]: depth };
}

/** Installs pushState tracking once per document. Safe to call repeatedly. */
export function installStepBackTracking() {
  if (typeof window === "undefined") return;
  const history = window.history as PatchedHistory;
  if (history.__mtStepBack) return;
  history.__mtStepBack = true;

  // A reload keeps the depth already stamped on this entry.
  const existing = stateDepth();
  if (existing !== null) writeStoredDepth(existing);

  const originalPush = history.pushState;
  history.pushState = function patchedPushState(data: unknown, unused: string, url?: string | URL | null) {
    const depth = currentDepth() + 1;
    writeStoredDepth(depth);
    return originalPush.call(this, withDepth(data, depth), unused, url);
  };

  // Keep the depth stamp if the router rewrites the current entry's state.
  const originalReplace = history.replaceState;
  history.replaceState = function patchedReplaceState(data: unknown, unused: string, url?: string | URL | null) {
    const depth = stateDepth();
    const incoming = data && typeof data === "object" ? (data as Record<string, unknown>)[DEPTH_KEY] : undefined;
    const next = depth !== null && typeof incoming !== "number" ? withDepth(data, depth) : data;
    return originalReplace.call(this, next, unused, url);
  };

  window.addEventListener("popstate", () => {
    const depth = stateDepth();
    if (depth !== null) writeStoredDepth(depth);
    else writeStoredDepth(Math.max(0, readStoredDepth() - 1));
  });
}

/** True when this tab has an earlier in-app history entry to go back to. */
export function canStepBack(): boolean {
  if (typeof window === "undefined") return false;
  installStepBackTracking();
  return currentDepth() > 0 && window.history.length > 1;
}

/** Goes back one in-app step, or opens the fallback when this tab has no earlier in-app entry. */
export function stepBackOrFallback(fallback = "/") {
  if (canStepBack()) {
    window.history.back();
    return;
  }
  window.location.assign(fallback);
}
