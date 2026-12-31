import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../../next.config";

type Entry = { path: string; state: Record<string, unknown> | null };
type Nav = typeof import("../../src/lib/nav/step-back");

function browser() {
  let entries: Entry[] = [{ path: "/", state: null }];
  let index = 0;
  const storage = new Map<string, string>();
  type FakeWindow = {
    location: { origin: string; pathname: string; href: string; assign: (path: string) => void };
    history: {
      state: Record<string, unknown> | null;
      length: number;
      pushState: (state: Record<string, unknown> | null, unused: string, url?: string) => void;
      replaceState: (state: Record<string, unknown> | null, unused: string, url?: string) => void;
      back: () => void;
    };
    crypto: Crypto;
    performance: { getEntriesByType: () => { type: string }[] };
    sessionStorage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
    addEventListener: (name: string, fn: (event: unknown) => void) => void;
    dispatch: (name: string, event: unknown) => void;
  };
  let win: FakeWindow;
  const assigned: string[] = [];

  function createDocument(type: "navigate" | "reload" | "back_forward") {
    const listeners = new Map<string, Set<(event: unknown) => void>>();
    const location = {
      origin: "https://myticket.example",
      get pathname() { return entries[index].path; },
      get href() { return "https://myticket.example" + entries[index].path; },
      assign: (path: string) => { assigned.push(path); },
    };
    const history = {
      get state() { return entries[index].state; },
      get length() { return entries.length; },
      pushState(state: Record<string, unknown> | null, _unused: string, url?: string) {
        entries = entries.slice(0, index + 1);
        entries.push({ path: url ?? entries[index].path, state: state ? { ...state } : null });
        index++;
      },
      replaceState(state: Record<string, unknown> | null, _unused: string, url?: string) {
        entries[index] = { path: url ?? entries[index].path, state: state ? { ...state } : null };
      },
      back() {
        if (index === 0) {
          assigned.push("outside");
          return;
        }
        index--;
        win.dispatch("popstate", {});
      },
    };
    win = {
      location,
      history,
      crypto: globalThis.crypto,
      performance: { getEntriesByType: () => [{ type }] },
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => { storage.set(key, value); },
        removeItem: (key: string) => { storage.delete(key); },
      },
      addEventListener(name: string, fn: (event: unknown) => void) {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)!.add(fn);
      },
      dispatch(name: string, event: unknown) {
        for (const fn of listeners.get(name) ?? []) fn(event);
      },
    };
    vi.stubGlobal("window", win);
  }

  async function loadDocument(type: "navigate" | "reload" | "back_forward"): Promise<Nav> {
    vi.resetModules();
    createDocument(type);
    const nav = await import("../../src/lib/nav/step-back");
    nav.installStepBackTracking();
    return nav;
  }

  function click(href: string) {
    const anchor = {
      href: new URL(href, "https://myticket.example").href,
      target: "",
      hasAttribute: () => false,
      matches: () => false,
    };
    win.dispatch("click", {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      target: { closest: () => anchor },
    });
  }

  return {
    get path() { return entries[index].path; },
    get state() { return entries[index].state; },
    assigned,
    start(path = "/") {
      entries = [{ path, state: null }];
      index = 0;
      return loadDocument("navigate");
    },
    push(path: string) {
      click(path);
      win.history.pushState({ __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: [path] }, "", path);
      win.history.replaceState({ __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: [path] }, "", path);
    },
    async fullLoad(clicked: string, destination = clicked) {
      click(clicked);
      win.dispatch("pagehide", {});
      entries = entries.slice(0, index + 1);
      entries.push({ path: destination, state: null });
      index++;
      const nav = await loadDocument("navigate");
      win.history.replaceState({ __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: [destination] }, "", destination);
      return nav;
    },
    async backDocument() {
      win.dispatch("pagehide", {});
      index--;
      return loadDocument("back_forward");
    },
    async forwardDocument() {
      win.dispatch("pagehide", {});
      index++;
      return loadDocument("back_forward");
    },
    async reload() {
      win.dispatch("pagehide", {});
      return loadDocument("reload");
    },
  };
}

describe("buyer step-by-step navigation", () => {
  let b: ReturnType<typeof browser>;
  beforeEach(() => { b = browser(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it("retraces / → /events → /e/a → /e/b → back → /e/a → back → /events", async () => {
    const nav = await b.start("/");
    b.push("/events");
    b.push("/e/a");
    b.push("/e/b");
    expect(nav.currentStep()).toBe(3);
    expect(b.state).toMatchObject({
      __NA: true,
      __PRIVATE_NEXTJS_INTERNALS_TREE: ["/e/b"],
      __mtStep: 3,
    });

    expect(nav.canStepBack()).toBe(true);
    nav.stepBackOrFallback("/");
    expect(b.path).toBe("/e/a");
    expect(nav.currentStep()).toBe(2);
    expect(nav.lastNavigationTransition()).toMatchObject({ kind: "pop", pathname: "/e/a", step: 2 });

    nav.stepBackOrFallback("/");
    expect(b.path).toBe("/events");
    expect(nav.currentStep()).toBe(1);

    nav.stepBackOrFallback("/");
    expect(b.path).toBe("/");
    expect(nav.currentStep()).toBe(0);
    expect(b.assigned).toEqual([]);
  });

  it("preserves each step when a related event opens as a full document", async () => {
    await b.start("/");
    b.push("/events");
    b.push("/e/a");

    let nav = await b.fullLoad("/e/b");
    expect(b.path).toBe("/e/b");
    expect(nav.currentStep()).toBe(3);
    expect(b.state).toMatchObject({ __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: ["/e/b"] });

    nav = await b.backDocument();
    expect(b.path).toBe("/e/a");
    expect(nav.currentStep()).toBe(2);

    nav = await b.forwardDocument();
    expect(b.path).toBe("/e/b");
    expect(nav.currentStep()).toBe(3);

    nav = await b.backDocument();
    nav.stepBackOrFallback("/");
    expect(b.path).toBe("/events");
    expect(nav.currentStep()).toBe(1);
    expect(b.assigned).toEqual([]);
  });

  it("does not inherit history from an external link or an unrelated destination", async () => {
    await b.start("/");
    b.push("/e/a");
    let nav = await b.fullLoad("https://external.example/", "/e/b");
    expect(nav.canStepBack()).toBe(false);

    await b.start("/");
    b.push("/e/a");
    nav = await b.fullLoad("/e/b", "/e/other");
    expect(nav.canStepBack()).toBe(false);
    nav.stepBackOrFallback("/");
    expect(b.assigned).toEqual(["/"]);
  });

  it("keeps the fallback for a directly opened or reloaded event", async () => {
    let nav = await b.start("/e/a");
    expect(nav.canStepBack()).toBe(false);
    b.push("/e/b");
    nav = await b.reload();
    expect(nav.canStepBack()).toBe(false);
    nav.stepBackOrFallback("/");
    expect(b.assigned).toEqual(["/"]);
  });
});

describe("public alias redirects", () => {
  it.each([
    ["/browse", "/events"],
    ["/legal/terms", "/terms"],
    ["/legal/privacy", "/privacy"],
    ["/login", "/auth/sign-in"],
  ])("redirects %s to %s", async (source, destination) => {
    const redirects = await nextConfig.redirects?.();
    expect(redirects?.filter((rule) => rule.source === source)).toEqual([
      { source, destination, permanent: false },
    ]);
  });
});
