import { describe, expect, it, vi } from "vitest";

import { sweepExpiredOutboxLeases } from "@/lib/worker/sweep-outbox";

describe("sweepExpiredOutboxLeases", () => {
  it("calls sweep_expired_outbox_leases RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    await sweepExpiredOutboxLeases(rpc);
    expect(rpc).toHaveBeenCalledWith("sweep_expired_outbox_leases");
  });

  it("throws when RPC returns error", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { message: "forbidden" } });
    await expect(sweepExpiredOutboxLeases(rpc)).rejects.toEqual({ message: "forbidden" });
  });
});