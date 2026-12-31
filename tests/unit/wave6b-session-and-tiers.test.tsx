import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  getUserImpl: vi.fn(),
  rpcImpl: vi.fn(),
  tiers: [] as { id: string; name: string; price_pesewas: number; quantity: number }[],
  cookiesSet: [] as { name: string; value: string; options?: Record<string, unknown> }[],
  hasAuthCookie: true,
  localPreview: false,
  profile: { display_name: "Kofi Mensah", phone: "0241234567" } as { display_name: string; phone: string } | null,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const err = new Error("REDIRECT " + url) as Error & { digest?: string };
    err.digest = "NEXT_REDIRECT;replace;" + url + ";303;";
    throw err;
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  usePathname: () => "/account/password",
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/headers", () => ({
  headers: async () => ({
    get: (name: string) => {
      if (name.toLowerCase() === "x-forwarded-proto") return "https";
      if (name.toLowerCase() === "host") return "myticket-staging.theouterspacegh.workers.dev";
      return null;
    },
  }),
  cookies: async () => ({
    getAll: () =>
      state.hasAuthCookie
        ? [{ name: "sb-test-auth-token", value: "token-value" }]
        : [],
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      state.cookiesSet.push({ name, value, options });
    },
    get: () => undefined,
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, opts: { cookies: { setAll: (c: { name: string; value: string; options?: Record<string, unknown> }[]) => void } }) => ({
    auth: {
      getUser: (...args: unknown[]) => state.getUserImpl(...args),
    },
    rpc: (name: string, args: Record<string, unknown>) => state.rpcImpl(name, args),
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        limit: () => chain,
        maybeSingle: async () => {
          if (table === "profiles") return { data: state.profile, error: null };
          return { data: null, error: null };
        },
        then: (resolve: (value: { data: unknown; error: null }) => void) => {
          if (table === "organizers") {
            return Promise.resolve(resolve({ data: [{ id: "org-1", display_name: "Kofi Events" }], error: null }));
          }
          if (table === "ticket_tiers") {
            return Promise.resolve(resolve({ data: state.tiers, error: null }));
          }
          return Promise.resolve(resolve({ data: [], error: null }));
        },
      };
      return chain;
    },
    __triggerSetAll: (cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) => {
      opts.cookies.setAll(cookiesToSet);
    },
  }),
}));

vi.mock("@/lib/checkout/memory", async (original) => {
  const mod = await original<typeof import("@/lib/checkout/memory")>();
  return {
    ...mod,
    isLocalPreview: () => state.localPreview,
  };
});

describe("Wave 6B — Auth session drops, 0-tier publish guard, and checkout hold 422 JSON", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    state.tiers = [];
    state.cookiesSet = [];
    state.hasAuthCookie = true;
    state.localPreview = false;
    state.profile = { display_name: "Kofi Mensah", phone: "0241234567" };
    state.getUserImpl.mockResolvedValue({
      data: { user: { id: "user-1", email: "kofi@example.com" } },
      error: null,
    });
    state.rpcImpl.mockResolvedValue({ data: { ok: true }, error: null });
  });

  describe("1. Auth session persistence & /account/password", () => {
    it("retries once on transient getUser error and preserves session", async () => {
      const { createClient, getAuthenticatedUser } = await import("@/lib/supabase/server");
      state.getUserImpl
        .mockResolvedValueOnce({
          data: { user: null },
          error: { name: "AuthRetryableFetchError", status: 503, message: "Upstream unavailable" },
        })
        .mockResolvedValueOnce({
          data: { user: { id: "user-1", email: "kofi@example.com" } },
          error: null,
        });

      const supabase = await createClient();
      const result = await getAuthenticatedUser(supabase);

      expect(result.user?.id).toBe("user-1");
      expect(result.transientError).toBe(false);
      expect(state.getUserImpl).toHaveBeenCalledTimes(2);
    });

    it("does not drop organizer session to /auth/sign-in on persistent transient auth error", async () => {
      const { POST } = await import("@/app/api/organizer/route");
      state.getUserImpl.mockResolvedValue({
        data: { user: null },
        error: { name: "AuthRetryableFetchError", status: 503, message: "Service unavailable" },
      });

      const form = new FormData();
      form.set("action", "publish");
      form.set("eventId", "evt-1");
      const req = new Request("https://myticket-staging.theouterspacegh.workers.dev/api/organizer", {
        method: "POST",
        body: form,
      });

      const res = await POST(req);
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toBeTruthy();
      const body = await res.json();
      expect(body.error).toBe("auth_temporarily_unavailable");
    });

    it("sets path='/' and SameSite=lax and Secure on HTTPS auth cookie writes", async () => {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = (await createClient()) as unknown as {
        __triggerSetAll: (c: { name: string; value: string; options?: Record<string, unknown> }[]) => void;
      };
      supabase.__triggerSetAll([{ name: "sb-test-auth-token", value: "refreshed" }]);

      expect(state.cookiesSet).toHaveLength(1);
      expect(state.cookiesSet[0].options).toMatchObject({
        path: "/",
        sameSite: "lax",
        secure: true,
      });
    });

    it("renders signed-in step-up UI on /account/password SSR without asking user to sign in again", async () => {
      const { default: PasswordPage } = await import("@/app/account/password/page");
      const element = await PasswordPage();
      const html = renderToStaticMarkup(element);

      expect(html).toContain("Confirm it");
      expect(html).toContain("kofi@example.com");
      expect(html).not.toContain("Sign in to continue");
    });

    it("preserves returnTo=/account/password when signed out on /account/password", async () => {
      state.hasAuthCookie = false;
      const { default: PasswordPage } = await import("@/app/account/password/page");
      const element = await PasswordPage();
      const html = renderToStaticMarkup(element);

      expect(html).toContain("Sign in to continue");
      expect(html).toContain("/auth/sign-in?returnTo=%2Faccount%2Fpassword");
    });
  });

  describe("2. Block 0-tier event publishing", () => {
    it("rejects publishing a 0-tier event with HTTP 422 JSON error and never calls publish_event RPC", async () => {
      const { POST } = await import("@/app/api/organizer/route");
      state.tiers = [];

      const form = new FormData();
      form.set("action", "publish");
      form.set("eventId", "evt-empty");
      const req = new Request("https://myticket-staging.theouterspacegh.workers.dev/api/organizer", {
        method: "POST",
        headers: { accept: "application/json" },
        body: form,
      });

      const res = await POST(req);
      expect(res.status).toBe(422);
      expect(res.headers.get("content-type")).toContain("application/json");
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error).toBe("needs_tier");
      expect(typeof json.message).toBe("string");
      expect(json.message.length).toBeGreaterThan(0);
      expect(state.rpcImpl).not.toHaveBeenCalledWith("publish_event", expect.anything());
    });

    it("rejects publishing an event whose tiers all have 0 quantity with HTTP 422 JSON", async () => {
      const { POST } = await import("@/app/api/organizer/route");
      state.tiers = [{ id: "t-1", name: "General", price_pesewas: 0, quantity: 0 }];

      const form = new FormData();
      form.set("action", "publish");
      form.set("eventId", "evt-zero-qty");
      const req = new Request("https://myticket-staging.theouterspacegh.workers.dev/api/organizer", {
        method: "POST",
        body: form,
      });

      const res = await POST(req);
      expect(res.status).toBe(422);
      const json = await res.json();
      expect(json.error).toBe("needs_tier");
      expect(state.rpcImpl).not.toHaveBeenCalledWith("publish_event", expect.anything());
    });

    it("redirects browser form submits to ?notice=needs_tier when publishing a 0-tier event", async () => {
      const { POST } = await import("@/app/api/organizer/route");
      state.tiers = [];

      const form = new FormData();
      form.set("action", "publish");
      form.set("eventId", "evt-empty-html");
      const req = new Request("https://myticket-staging.theouterspacegh.workers.dev/api/organizer", {
        method: "POST",
        headers: { accept: "text/html,application/xhtml+xml" },
        body: form,
      });

      await expect(POST(req)).rejects.toThrow("REDIRECT /organizer/events/evt-empty-html?notice=needs_tier");
      expect(state.rpcImpl).not.toHaveBeenCalledWith("publish_event", expect.anything());
    });

    it("allows publishing an event with at least 1 valid tier", async () => {
      const { POST } = await import("@/app/api/organizer/route");
      state.tiers = [{ id: "t-1", name: "General", price_pesewas: 0, quantity: 50 }];

      const form = new FormData();
      form.set("action", "publish");
      form.set("eventId", "evt-valid");
      const req = new Request("https://myticket-staging.theouterspacegh.workers.dev/api/organizer", {
        method: "POST",
        body: form,
      });

      await expect(POST(req)).rejects.toThrow("REDIRECT /organizer/events/evt-valid?published=1");
      expect(state.rpcImpl).toHaveBeenCalledWith("publish_event", { p_event_id: "evt-valid" });
    });

    it("blocks 0-tier publishing in local memoryStore as well", async () => {
      const { memoryStore } = await import("@/lib/checkout/memory");
      const store = memoryStore();
      const created = store.createEvent({
        title: "Empty Tier Show",
        venue: "Accra",
        description: "Test event with no tiers",
        startsAt: "2027-05-01T18:00:00.000Z",
        endsAt: "2027-05-01T22:00:00.000Z",
        visibility: "public",
        tiers: [],
      });
      const result = store.publish(created.id);
      expect(result).toEqual({ ok: false, error: "needs_tier" });
    });
  });

  describe("3. Structured 422 JSON body on POST /api/checkout/hold", () => {
    it("returns HTTP 422 with structured JSON error and Content-Type application/json for {}", async () => {
      const { POST } = await import("@/app/api/checkout/[action]/route");
      state.localPreview = true;

      const res = await POST(
        new Request("http://local/api/checkout/hold", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
        { params: Promise.resolve({ action: "hold" }) },
      );

      expect(res.status).toBe(422);
      expect(res.headers.get("content-type")).toContain("application/json");
      const raw = await res.text();
      expect(raw.length).toBeGreaterThan(2);
      const body = JSON.parse(raw);
      expect(body.ok).toBe(false);
      expect(body.error).toBe("invalid_request");
      expect(typeof body.message).toBe("string");
      expect(body.message.length).toBeGreaterThan(0);
    });

    it("returns HTTP 422 with structured JSON error for completely empty body", async () => {
      const { POST } = await import("@/app/api/checkout/[action]/route");
      state.localPreview = true;

      const res = await POST(
        new Request("http://local/api/checkout/hold", {
          method: "POST",
          body: "",
        }),
        { params: Promise.resolve({ action: "hold" }) },
      );

      expect(res.status).toBe(422);
      expect(res.headers.get("content-type")).toContain("application/json");
      const body = await res.json();
      expect(body.ok).toBe(false);
      expect(body.error).toBe("invalid_request");
      expect(typeof body.message).toBe("string");
    });
  });
});
