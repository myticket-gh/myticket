import { describe, expect, it } from "vitest";

import { asSqlRpc, asSqlRpcOptional } from "@/lib/supabase/sql-rpc-null";

describe("sql-rpc-null", () => {
  it("preserves JSON null for optional RPC fields", () => {
    expect(asSqlRpcOptional<string>(null)).toBe(null);
    expect(asSqlRpcOptional<string>(undefined)).toBe(null);
    expect(asSqlRpcOptional("")).toBe("");
    expect(asSqlRpcOptional(0)).toBe(0);
  });

  it("preserves explicit JSON null", () => {
    expect(asSqlRpc<number>(null)).toBe(null);
  });
});