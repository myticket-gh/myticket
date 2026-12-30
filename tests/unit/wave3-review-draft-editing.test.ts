import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  event: {} as Record<string, unknown>,
  tier: null as Record<string, unknown> | null,
  rpcResult: { data: { ok: true }, error: null } as { data: unknown; error: unknown },
  publishBeforeUpdate: false,
  writes: [] as string[],
  rpc: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error("REDIRECT " + url); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("next/headers", () => ({ headers: async () => ({ get: () => null }) }));
vi.mock("@/lib/checkout/memory", async (original) => ({
  ...(await original<typeof import("@/lib/checkout/memory")>()),
  isLocalPreview: () => false,
}));
vi.mock("@/lib/supabase/server", () => {
  function from(table: string) {
    const filters: [string, unknown][] = [];
    let patch: Row | null = null;
    const run = () => {
      if (table === "ticket_tiers") return { data: db.tier, error: null };
      if (patch && db.publishBeforeUpdate) db.event.status = "published";
      const matches = filters.every(([key, value]) => db.event[key] === value);
      if (!matches) return { data: null, error: null };
      if (patch) {
        Object.assign(db.event, patch);
        db.writes.push("event");
      }
      return { data: { ...db.event, ticket_tiers: [] }, error: null };
    };
    const chain = {
      select: () => chain,
      update: (value: Row) => { patch = value; return chain; },
      eq: (key: string, value: unknown) => { filters.push([key, value]); return chain; },
      limit: async () => ({ data: [{ id: "org-1", display_name: "Host", payout_ready: true }], error: null }),
      maybeSingle: async () => run(),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
        const result = run();
        return Promise.resolve({ data: result.data ? [result.data] : [], error: null }).then(resolve, reject);
      },
    };
    return chain;
  }
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from,
    rpc: db.rpc,
  };
  return { createClient: async () => client, createServiceClient: () => client };
});

import EditEventPage from "@/app/organizer/events/[id]/edit/page";
import { handleOrganiserForm } from "@/lib/organizer/actions";

function form(overrides: Record<string, string> = {}) {
  const values = {
    action: "event-update",
    eventId: "event-1",
    title: "Updated draft",
    venue: "Accra",
    description: "Music",
    price: "20",
    quantity: "50",
    tier: "General",
    tierId: "tier-1",
    starts: "2027-03-20T19:00",
    ends: "2027-03-20T23:00",
    ...overrides,
  };
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function edit(id = "event-1") {
  return EditEventPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });
}

beforeEach(() => {
  db.event = {
    id: "event-1",
    organizer_id: "org-1",
    slug: "draft",
    title: "Draft",
    status: "draft",
    visibility: "public",
    venue_name: "Accra",
    starts_at: "2027-03-20T19:00:00Z",
    ends_at: "2027-03-20T23:00:00Z",
    is_example: false,
  };
  db.tier = { sales_opens_at: null, sales_closes_at: null, hide_after_close: false, max_per_order: null };
  db.rpcResult = { data: { ok: true }, error: null };
  db.publishBeforeUpdate = false;
  db.writes = [];
  db.rpc.mockReset();
  db.rpc.mockImplementation(async () => db.rpcResult);
});

describe("draft-only event editing", () => {
  it("saves a draft and opens its editor", async () => {
    await expect(edit()).resolves.toBeTruthy();
    await expect(handleOrganiserForm(form())).rejects.toThrow("REDIRECT /organizer/events/event-1?notice=saved");
    expect(db.event.title).toBe("Updated draft");
    expect(db.rpc).toHaveBeenCalledTimes(1);
  });

  it.each(["published", "pending", "cancelled", "ended"])("redirects a %s event away from the draft editor and rejects updates", async (status) => {
    db.event.status = status;
    await expect(edit()).rejects.toThrow(/^REDIRECT \/organizer\/events\/event-1$/);
    await expect(handleOrganiserForm(form())).rejects.toThrow(/^REDIRECT \/organizer\/events\/event-1(\?|$)/);
    expect(db.writes).toEqual([]);
    expect(db.rpc).not.toHaveBeenCalled();
    expect(db.event.starts_at).toBe("2027-03-20T19:00:00Z");
  });

  it("does not update an event published between the draft check and the write", async () => {
    db.publishBeforeUpdate = true;
    await expect(handleOrganiserForm(form())).rejects.toThrow(/^REDIRECT \/organizer\/events\/event-1(\?|$)/);
    expect(db.writes).toEqual([]);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it.each([
    { starts: "2027-03-20T19:00", ends: "2027-03-20T19:00" },
    { starts: "2027-03-20T19:00", ends: "2027-03-20T18:00" },
    { starts: "", ends: "2027-03-20T18:00" },
    { starts: "2027-03-21T19:00", ends: "" },
    { starts: "invalid", ends: "2027-03-20T23:00" },
    { starts: "2027-03-20T19:00", ends: "invalid" },
  ])("rejects invalid dates before writing: %o", async (dates) => {
    await expect(handleOrganiserForm(form(dates))).rejects.toThrow("REDIRECT /organizer/events/event-1/edit?notice=draft_dates");
    expect(db.writes).toEqual([]);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it.each([
    { data: null, error: { message: "database error" } },
    { data: { ok: false, error: "needs_fix" }, error: null },
    { data: null, error: null },
  ])("does not report a saved draft when the ticket tier fails: %o", async (result) => {
    db.rpcResult = result;
    await expect(handleOrganiserForm(form())).rejects.toThrow("REDIRECT /organizer/events/event-1/edit?notice=draft_tier_failed");
  });

  it("does not report a saved draft when the requested ticket tier is missing", async () => {
    db.tier = null;
    await expect(handleOrganiserForm(form())).rejects.toThrow("REDIRECT /organizer/events/event-1/edit?notice=draft_tier_missing");
    expect(db.writes).toEqual([]);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
