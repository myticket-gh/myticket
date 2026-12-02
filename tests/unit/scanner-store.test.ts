import { describe, expect, it } from "vitest";

import { openScanLog } from "@/lib/scanner/scan-log";

describe("scanner storage", () => {
  it("does not readmit or unlock after the log is reopened", async () => {
    const backing = new Map<string, unknown>();
    const first = openScanLog(backing);
    await first.rememberScan({ token: "ticket-1", scannedAt: "2026-12-02T03:00:00.000Z", admitted: true });
    await first.rememberLock({ wrong: 5, lockedUntil: 1_700_000_000_000 });
    const second = openScanLog(backing);
    expect((await second.prior("ticket-1"))?.scannedAt).toBe("2026-12-02T03:00:00.000Z");
    expect((await second.lock()).wrong).toBe(5);
    expect((await second.lock()).lockedUntil).toBe(1_700_000_000_000);
  });
});
