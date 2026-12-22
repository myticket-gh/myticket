import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn(async () => ({ sent: 0 })));
const snapshot = vi.hoisted(() =>
  vi.fn(async (): Promise<{ data: unknown; error: { message: string } | null }> => ({
    data: { ok: false, error: "forbidden" },
    error: null,
  })),
);
const note = vi.hoisted(() =>
  vi.fn(async (): Promise<{ data: unknown; error: { message: string } | null }> => ({
    data: { ok: true },
    error: null,
  })),
);

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const error = new Error("REDIRECT") as Error & { url: string };
    error.url = url;
    throw error;
  },
}));

vi.mock("@/lib/payments/send-transfers", () => ({
  sendScheduledPayouts: () => send(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { email: "owner@example.com" } }, error: null }),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: "aal2" }, error: null }),
        listFactors: async () => ({ data: { totp: [] }, error: null }),
      },
    },
    rpc: async (fn: string) => {
      if (fn === "is_platform_admin") return { data: true, error: null };
      if (fn === "admin_payout_snapshot") return snapshot();
      if (fn === "note_manual_payout_release") return note();
      return { data: null, error: { message: "unexpected" } };
    },
  }),
}));

import { POST } from "@/app/api/admin/payout-release/route";

async function post(reason: string): Promise<string> {
  const previous = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const previousPaystack = process.env.MYTICKET_PAYSTACK_SECRET_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-role";
  process.env.MYTICKET_PAYSTACK_SECRET_KEY = "sk_test_unit_placeholder";
  const body = new FormData();
  body.set("reason", reason);
  try {
    await POST(new Request("http://localhost/api/admin/payout-release", { method: "POST", body }));
    return "";
  } catch (error) {
    return error instanceof Error && "url" in error ? String((error as { url?: string }).url) : "";
  } finally {
    if (previous === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previous;
    if (previousPaystack === undefined) delete process.env.MYTICKET_PAYSTACK_SECRET_KEY;
    else process.env.MYTICKET_PAYSTACK_SECRET_KEY = previousPaystack;
  }
}

describe("admin payout release route", () => {
  beforeEach(() => {
    send.mockClear();
    note.mockClear();
    snapshot.mockReset();
    note.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it("does not claim or send for a non-owner aal2 session", async () => {
    snapshot.mockResolvedValue({ data: { ok: false, error: "forbidden" }, error: null });
    const url = await post("release the hold");
    expect({ url, sent: send.mock.calls.length, noted: note.mock.calls.length }).toEqual({
      url: "/admin/payouts?done=forbidden",
      sent: 0,
      noted: 0,
    });
  });

  it("does not claim or send for a non-admin aal2 user", async () => {
    snapshot.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    const url = await post("release the hold");
    expect({ url, sent: send.mock.calls.length }).toEqual({
      url: "/admin/payouts?done=forbidden",
      sent: 0,
    });
  });

  it("sends only after the owner check and a written reason", async () => {
    snapshot.mockResolvedValue({ data: { ok: true }, error: null });
    const missing = await post("   ");
    send.mockResolvedValueOnce({ sent: 1 });
    const sent = await post("owner asked to release the hold");
    expect({ missing, sent, calls: send.mock.calls.length, noted: note.mock.calls.length }).toEqual({
      missing: "/admin/payouts?done=reason_required",
      sent: "/admin/payouts?done=sent",
      calls: 1,
      noted: 1,
    });
  });

  it("says nothing was sent when the job sends nothing", async () => {
    snapshot.mockResolvedValue({ data: { ok: true }, error: null });
    send.mockResolvedValueOnce({ sent: 0 });
    const url = await post("owner asked to release the hold");
    expect({ url, noted: note.mock.calls.length }).toEqual({
      url: "/admin/payouts?done=none",
      noted: 1,
    });
  });
});
