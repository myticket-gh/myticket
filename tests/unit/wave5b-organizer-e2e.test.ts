import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
type Result = { data: unknown; error: unknown };

const db = vi.hoisted(() => ({
  event: {} as Record<string, unknown>,
  tiers: [] as Record<string, unknown>[],
  logoUrl: null as string | null,
  uploadError: null as unknown,
  publicUrl: "https://cdn.example.test/event-posters/x.png" as string | null,
  eventUpdateRows: true,
  tierUpdateCalls: 0,
  inserts: [] as { table: string; row: Record<string, unknown> }[],
  insertError: null as unknown,
  uploads: 0,
  rpc: vi.fn(),
  rpcCalls: [] as { name: string; args: Record<string, unknown> }[],
  rpcFailFor: null as string | null,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("REDIRECT " + url);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: () => null }),
  cookies: async () => ({ set: () => undefined, get: () => undefined }),
}));
vi.mock("@/lib/checkout/memory", async (original) => ({
  ...(await original<typeof import("@/lib/checkout/memory")>()),
  isLocalPreview: () => false,
}));
vi.mock("@/lib/supabase/server", () => {
  function from(table: string) {
    const filters: [string, unknown][] = [];
    let op: "select" | "update" | "insert" | "delete" = "select";
    let patch: Row | null = null;
    const rows = (): Row[] => {
      if (table === "ticket_tiers") {
        return db.tiers.filter((tier) => filters.every(([key, value]) => tier[key] === value));
      }
      if (table === "events") {
        return filters.every(([key, value]) => db.event[key] === value) ? [db.event] : [];
      }
      return [];
    };
    const run = (): Result => {
      if (table === "organizers") {
        if (op === "update") {
          db.logoUrl = String(patch?.logo_url ?? db.logoUrl ?? "");
          return { data: [{ id: "org-1" }], error: null };
        }
        return { data: [{ id: "org-1", display_name: "Ama Mensah" }], error: null };
      }
      if (op === "insert") return { data: null, error: db.insertError };
      if (op === "update") {
        if (table === "ticket_tiers") {
          // Mirrors RLS: ticket_tiers has no UPDATE policy, so the signed-in client updates 0 rows.
          db.tierUpdateCalls += 1;
          return { data: [], error: null };
        }
        if (table === "events" && patch && "poster_url" in patch) {
          if (!db.eventUpdateRows) return { data: [], error: null };
          db.event.poster_url = patch.poster_url;
          return { data: [{ id: db.event.id }], error: null };
        }
        const matched = rows();
        for (const row of matched) Object.assign(row, patch);
        return { data: matched.map((row) => ({ ...row })), error: null };
      }
      if (op === "delete") return { data: [], error: null };
      return { data: rows().map((row) => ({ ...row })), error: null };
    };
    const chain = {
      select: () => chain,
      insert: (row: Row) => {
        op = "insert";
        db.inserts.push({ table, row });
        return chain;
      },
      update: (value: Row) => {
        op = "update";
        patch = value;
        return chain;
      },
      delete: () => {
        op = "delete";
        return chain;
      },
      eq: (key: string, value: unknown) => {
        filters.push([key, value]);
        return chain;
      },
      limit: async () => run(),
      maybeSingle: async () => {
        const result = run();
        const list = Array.isArray(result.data) ? result.data : [];
        return { data: list[0] ?? null, error: result.error };
      },
      single: async () => {
        const result = run();
        const list = Array.isArray(result.data) ? result.data : [];
        return { data: list[0] ?? null, error: result.error };
      },
      then: (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(run()).then(resolve, reject),
    };
    return chain;
  }
  const storage = {
    from: () => ({
      upload: async () => {
        db.uploads += 1;
        return db.uploadError ? { data: null, error: db.uploadError } : { data: { path: "stored" }, error: null };
      },
      getPublicUrl: () => ({ data: { publicUrl: db.publicUrl } }),
      remove: async () => ({ data: [], error: null }),
    }),
  };
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: "user-1", email: "ama@example.com" } } }) },
    from,
    storage,
    rpc: async (name: string, args: Record<string, unknown>) => {
      db.rpcCalls.push({ name, args });
      return db.rpc(name, args);
    },
  };
  return { createClient: async () => client, createServiceClient: () => client };
});

import { handleOrganiserForm, noticeText } from "@/lib/organizer/actions";
import { readCookieValue, cityCookieName } from "@/lib/organizer/display-name";
import { durationText } from "@/components/organizer/tools/DurationLine";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
// ISO BMFF header with the "heic" brand, as iPhone photos are stored.
const HEIC = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

function file(bytes: Uint8Array, name: string, type: string): File {
  return new File([bytes as BlobPart], name, { type });
}

function updateForm(extra: Record<string, string>[] = [], poster?: File): FormData {
  const data = new FormData();
  const base: Record<string, string> = {
    action: "event-update",
    eventId: "event-1",
    title: "Updated draft",
    venue: "Accra",
    description: "Music",
    starts: "2027-03-20T19:00",
    ends: "2027-03-20T23:00",
  };
  for (const [key, value] of Object.entries(base)) data.set(key, value);
  const rows = [{ id: "tier-1", name: "General", price: "20", quantity: "50" }, ...extra];
  for (const row of rows) {
    data.append("tierId", row.id);
    data.append("tier", row.name);
    data.append("price", row.price);
    data.append("quantity", row.quantity);
  }
  if (poster) data.set("poster", poster);
  return data;
}

async function redirectOf(form: FormData): Promise<string> {
  try {
    await handleOrganiserForm(form);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith("REDIRECT ")) return message.slice("REDIRECT ".length);
    throw error;
  }
  throw new Error("no redirect");
}

beforeEach(() => {
  db.event = {
    id: "event-1",
    organizer_id: "org-1",
    status: "draft",
    starts_at: "2027-03-20T19:00:00Z",
    ends_at: "2027-03-20T23:00:00Z",
    poster_url: null,
  };
  db.tiers = [
    { id: "tier-1", event_id: "event-1", sales_opens_at: null, sales_closes_at: null, hide_after_close: false, max_per_order: null },
    { id: "tier-2", event_id: "event-1", sales_opens_at: null, sales_closes_at: null, hide_after_close: false, max_per_order: 4 },
  ];
  db.logoUrl = null;
  db.uploadError = null;
  db.publicUrl = "https://cdn.example.test/event-posters/x.png";
  db.eventUpdateRows = true;
  db.tierUpdateCalls = 0;
  db.inserts = [];
  db.insertError = null;
  db.uploads = 0;
  db.rpcCalls = [];
  db.rpcFailFor = null;
  db.rpc.mockReset();
  db.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => {
    if (db.rpcFailFor && args.p_tier_id === db.rpcFailFor) return { data: { ok: false, error: "needs_fix" }, error: null };
    const tier = db.tiers.find((row) => row.id === args.p_tier_id);
    if (tier) {
      tier.name = args.p_name;
      tier.price_pesewas = args.p_price_pesewas;
      tier.quantity = args.p_quantity;
    }
    return { data: { ok: true, id: args.p_tier_id }, error: null };
  });
});

describe("poster upload errors are shown, not swallowed", () => {
  it("reports poster-type when the poster bytes are HEIC", async () => {
    const url = await redirectOf(updateForm([], file(HEIC, "IMG_0001.HEIC", "image/heic")));
    expect(url).toBe("/organizer/events/event-1?notice=poster-type");
    expect(db.uploads).toBe(0);
    expect(db.event.poster_url).toBeNull();
  });

  it("reports poster-type when the poster is over 5 MB", async () => {
    const big = new Uint8Array(5_000_001);
    big.set(PNG);
    const url = await redirectOf(updateForm([], file(big, "big.png", "image/png")));
    expect(url).toBe("/organizer/events/event-1?notice=poster-type");
    expect(db.uploads).toBe(0);
  });

  it("reports poster-store when storage rejects the upload", async () => {
    db.uploadError = { message: "storage down" };
    const url = await redirectOf(updateForm([], file(PNG, "poster.png", "image/png")));
    expect(url).toBe("/organizer/events/event-1?notice=poster-store");
    expect(db.event.poster_url).toBeNull();
  });

  it("reports poster-store when the event row is not updated", async () => {
    db.eventUpdateRows = false;
    const url = await redirectOf(updateForm([], file(PNG, "poster.png", "image/png")));
    expect(url).toBe("/organizer/events/event-1?notice=poster-store");
  });

  it("saves a valid PNG poster and reports Saved", async () => {
    const url = await redirectOf(updateForm([], file(PNG, "poster.png", "image/png")));
    expect(url).toBe("/organizer/events/event-1?notice=saved");
    expect(db.event.poster_url).toBe(db.publicUrl);
  });

  it("still reports Saved when no poster file is chosen", async () => {
    const url = await redirectOf(updateForm([], file(new Uint8Array(), "", "application/octet-stream")));
    expect(url).toBe("/organizer/events/event-1?notice=saved");
  });
});

describe("extra ticket types on a draft", () => {
  it("saves an existing extra tier through organiser_save_tier instead of a direct update", async () => {
    const url = await redirectOf(updateForm([{ id: "tier-2", name: "VIP", price: "80", quantity: "10" }]));
    expect(url).toBe("/organizer/events/event-1?notice=saved");
    const extra = db.rpcCalls.find((call) => call.name === "organiser_save_tier" && call.args.p_tier_id === "tier-2");
    expect(extra?.args).toMatchObject({ p_event_id: "event-1", p_name: "VIP", p_price_pesewas: 8000, p_quantity: 10, p_max_per_order: 4 });
    expect(db.tierUpdateCalls).toBe(0);
    expect(db.tiers.find((tier) => tier.id === "tier-2")).toMatchObject({ name: "VIP", price_pesewas: 8000, quantity: 10 });
  });

  it("reports an error instead of Saved when the extra tier RPC fails", async () => {
    db.rpcFailFor = "tier-2";
    const url = await redirectOf(updateForm([{ id: "tier-2", name: "VIP", price: "80", quantity: "10" }]));
    expect(url).toBe("/organizer/events/event-1/edit?notice=draft_tier_failed");
  });

  it("reports an error when a new extra tier cannot be inserted", async () => {
    db.insertError = { message: "insert failed" };
    const url = await redirectOf(updateForm([{ id: "", name: "Student", price: "10", quantity: "5" }]));
    expect(url).toBe("/organizer/events/event-1/edit?notice=draft_tier_failed");
  });

  it("reports an error when an extra tier has an invalid price", async () => {
    const url = await redirectOf(updateForm([{ id: "tier-2", name: "VIP", price: "abc", quantity: "10" }]));
    expect(url).toBe("/organizer/events/event-1/edit?notice=draft_tier_failed");
  });
});

describe("profile photo upload", () => {
  function avatarForm(photo: File): FormData {
    const data = new FormData();
    data.set("action", "avatar");
    data.set("name", "Ama Mensah");
    data.set("avatar", photo);
    return data;
  }

  it.each([
    ["an SVG", file(SVG, "photo.svg", "image/svg+xml")],
    ["a HEIC photo", file(HEIC, "photo.heic", "image/heic")],
  ])("rejects %s with a profile-photo message", async (_label, photo) => {
    const url = await redirectOf(avatarForm(photo));
    expect(url).toBe("/organizer/profile?notice=photo-type");
    expect(db.uploads).toBe(0);
    const text = noticeText("photo-type") ?? "";
    expect(text).toContain("profile photo");
    expect(text.toLowerCase()).not.toContain("poster");
  });

  it("rejects an oversized profile photo", async () => {
    const big = new Uint8Array(5_000_001);
    big.set(PNG);
    expect(await redirectOf(avatarForm(file(big, "big.png", "image/png")))).toBe("/organizer/profile?notice=photo-type");
  });

  it("reports a profile-photo storage error when the upload fails", async () => {
    db.uploadError = { message: "storage down" };
    expect(await redirectOf(avatarForm(file(PNG, "me.png", "image/png")))).toBe("/organizer/profile?notice=photo-store");
    expect(noticeText("photo-store")).toContain("profile photo");
  });

  it("saves a valid profile photo", async () => {
    expect(await redirectOf(avatarForm(file(PNG, "me.png", "image/png")))).toBe("/organizer/profile?notice=saved");
    expect(db.logoUrl).toBe(db.publicUrl);
  });
});

describe("duration line", () => {
  it("describes a same-day event without a next-day note", () => {
    expect(durationText("2027-03-20", "19:00", "2027-03-20", "23:00")).toBe("Lasts 4 hours");
  });

  it("says ends next day for an overnight event ending the next day", () => {
    expect(durationText("2027-03-20", "22:00", "2027-03-21", "02:00")).toBe("Lasts 4 hours · ends next day");
  });

  it("uses multi-day text when the event ends two or more days later", () => {
    expect(durationText("2027-03-20", "19:00", "2027-03-22", "19:00")).toBe("Lasts 48 hours · ends 2 days later");
    expect(durationText("2027-03-20", "19:00", "2027-03-23", "21:30")).toBe("Lasts 74 hours 30 minutes · ends 3 days later");
  });

  it("rejects an end before the start", () => {
    expect(durationText("2027-03-20", "19:00", "2027-03-20", "18:00")).toBe("The event must end after it starts");
    expect(durationText("2027-03-21", "19:00", "2027-03-20", "18:00")).toBe("The event must end after it starts");
  });
});

describe("city cookie parser", () => {
  it("reads a saved city", () => {
    const name = cityCookieName("event-1");
    expect(readCookieValue(`a=1; ${name}=Kumasi; b=2`, name)).toBe("Kumasi");
    expect(readCookieValue(`${name}=Cape%20Coast`, name)).toBe("Cape Coast");
  });

  it("returns undefined for malformed percent-encoding instead of throwing", () => {
    const name = cityCookieName("event-1");
    expect(() => readCookieValue(`${name}=%E0%A4%A`, name)).not.toThrow();
    expect(readCookieValue(`${name}=%E0%A4%A`, name)).toBeUndefined();
    expect(readCookieValue(null, name)).toBeUndefined();
  });
});
