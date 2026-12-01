import { describe, expect, it } from "vitest";

import { assertLocalDatabaseUrl } from "@/lib/db/assert-local-database-url";

describe("assertLocalDatabaseUrl", () => {
  it("allows default local supabase port", () => {
    expect(assertLocalDatabaseUrl("postgresql://postgres:postgres@127.0.0.1:54322/postgres")).toContain(
      "127.0.0.1",
    );
  });

  it("refuses remote hosts", () => {
    expect(() =>
      assertLocalDatabaseUrl("postgresql://postgres:secret@db.example.supabase.co:5432/postgres"),
    ).toThrow(/not local/);
  });
});