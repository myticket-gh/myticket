import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const { createClientMock, hasAuthCookieMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  hasAuthCookieMock: vi.fn(async () => true),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
  hasAuthCookie: hasAuthCookieMock,
}));

import DeletePage from "../../src/app/account/delete/page";
import { accountWhoami } from "../../src/lib/account/security-actions";

afterEach(() => {
  createClientMock.mockReset();
  hasAuthCookieMock.mockReset();
  hasAuthCookieMock.mockResolvedValue(true);
  vi.unstubAllEnvs();
});

describe("accountWhoami error resilience and /account/delete SSR", () => {
  it("returns signedIn: false instead of throwing when Supabase createClient or getUser fails", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    createClientMock.mockRejectedValue(new Error("worker_timeout"));

    const result = await accountWhoami();
    expect(result).toEqual({ signedIn: false });
  });

  it("short-circuits without calling Supabase when no auth cookie is present", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    hasAuthCookieMock.mockResolvedValue(false);

    const result = await accountWhoami();
    expect(result).toEqual({ signedIn: false });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("renders DeletePage on the server without getting stuck on Loading your account", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    hasAuthCookieMock.mockResolvedValue(false);

    const html = renderToStaticMarkup(await DeletePage());
    expect(html).not.toContain("Loading your account.");
    expect(html).toContain("Sign in to continue");
  });

  it("renders the delete confirmation form immediately on SSR for signed-in users", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpomuthjhpjivauuvjso.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    hasAuthCookieMock.mockResolvedValue(true);
    createClientMock.mockResolvedValue({
      auth: {
        getUser: async () => ({
          data: { user: { id: "u1", email: "buyer@example.com" } },
          error: null,
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { display_name: "Ama", phone: "+233240000000" }, error: null }),
          }),
        }),
      }),
    });

    const html = renderToStaticMarkup(await DeletePage());
    expect(html).not.toContain("Loading your account.");
    expect(html).toContain("Delete your account?");
    expect(html).toContain("Type DELETE to confirm");
  });
});
