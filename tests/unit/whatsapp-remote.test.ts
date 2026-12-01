import { afterEach, describe, expect, it, vi } from "vitest";

const inserts: { table: string; row: Record<string, unknown> }[] = [];
let duplicate = false;

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from(table: string) {
      return {
        insert(row: Record<string, unknown>) {
          inserts.push({ table, row });
          return Promise.resolve({ error: duplicate ? { code: "23505" } : null });
        },
        upsert(row: Record<string, unknown>) {
          inserts.push({ table, row });
          return Promise.resolve({ error: null });
        },
      };
    },
  }),
}));

describe("whatsapp remote inbox", () => {
  afterEach(() => {
    inserts.length = 0;
    duplicate = false;
    vi.unstubAllEnvs();
  });

  it("stores a WhatsApp message id once and treats the unique violation as a replay", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    const { acceptWhatsappInbox } = await import("@/lib/whatsapp/remote");
    expect(await acceptWhatsappInbox("wamid.remote", { from: "233244000000" })).toBe("new");
    duplicate = true;
    expect(await acceptWhatsappInbox("wamid.remote", { from: "233244000000" })).toBe("replay");
    expect(inserts).toHaveLength(2);
    expect(inserts[0]).toMatchObject({
      table: "inbox_events",
      row: { provider: "whatsapp", provider_event_id: "wamid.remote" },
    });
  });
});
