import { describe, expect, it, vi } from "vitest";

import { queryIsPlatformAdminDb } from "@/lib/auth/platform-admin-db";

describe("queryIsPlatformAdminDb", () => {
  it("calls is_platform_admin RPC and returns true when DB says admin", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    await expect(queryIsPlatformAdminDb(rpc)).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("is_platform_admin");
  });

  it("returns false on RPC error (fail closed)", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "denied" } });
    await expect(queryIsPlatformAdminDb(rpc)).resolves.toBe(false);
  });

  it("returns false when data is not true", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(queryIsPlatformAdminDb(rpc)).resolves.toBe(false);
  });
});