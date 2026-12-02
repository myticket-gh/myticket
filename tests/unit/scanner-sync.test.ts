import { describe, expect, it } from "vitest";

import { resolveAdmissions, type UploadedScan } from "@/lib/scanner/sync";

function scan(over: Partial<UploadedScan>): UploadedScan {
  return {
    clientScanId: "a",
    token: "ticket",
    method: "qr",
    admitted: true,
    scannedAt: "2026-12-02T18:00:00.000Z",
    ...over,
  };
}

describe("resolveAdmissions", () => {
  it("lets the earliest scan win and flags the later one", () => {
    const result = resolveAdmissions([
      scan({ clientScanId: "late", scannedAt: "2026-12-02T18:00:05.000Z" }),
      scan({ clientScanId: "early", scannedAt: "2026-12-02T18:00:01.000Z" }),
    ]);
    expect(result.winnerId).toBe("early");
    expect(result.flagged).toEqual(["late"]);
  });

  it("keeps the first received scan when the times are equal", () => {
    const result = resolveAdmissions([
      scan({ clientScanId: "zzz-first", scannedAt: "2026-12-02T18:00:01.000Z" }),
      scan({ clientScanId: "aaa-later", scannedAt: "2026-12-02T18:00:01.000Z" }),
    ]);
    expect(result.winnerId).toBe("zzz-first");
    expect(result.flagged).toEqual(["aaa-later"]);
  });

  it("lets the lower receive sequence win when the times are equal", () => {
    const laterFirst = resolveAdmissions([
      scan({ clientScanId: "later", scannedAt: "2026-12-02T18:00:01.000Z", receiveSeq: 9 }),
      scan({ clientScanId: "earlier", scannedAt: "2026-12-02T18:00:01.000Z", receiveSeq: 2 }),
    ]);
    expect(laterFirst.winnerId).toBe("earlier");
    expect(laterFirst.flagged).toEqual(["later"]);

    const earlierFirst = resolveAdmissions([
      scan({ clientScanId: "earlier", scannedAt: "2026-12-02T18:00:01.000Z", receiveSeq: 2 }),
      scan({ clientScanId: "later", scannedAt: "2026-12-02T18:00:01.000Z", receiveSeq: 9 }),
    ]);
    expect(earlierFirst.winnerId).toBe("earlier");
    expect(earlierFirst.flagged).toEqual(["later"]);
  });

  it("does not use the client id to break a tie", () => {
    const result = resolveAdmissions([
      scan({ clientScanId: "b", scannedAt: "2026-12-02T18:00:01.000Z" }),
      scan({ clientScanId: "a", scannedAt: "2026-12-02T18:00:01.000Z" }),
    ]);
    expect(result.winnerId).toBe("b");
    expect(result.flagged).toEqual(["a"]);
  });

  it("treats the same client id as one scan", () => {
    const once = resolveAdmissions([scan({ clientScanId: "same" }), scan({ clientScanId: "same" })]);
    expect(once.winnerId).toBe("same");
    expect(once.flagged).toEqual([]);
    expect(once.rows).toHaveLength(1);
  });

  it("does not let a backup entry beat a QR for the QR flag", () => {
    const result = resolveAdmissions([
      scan({ clientScanId: "manual", method: "backup", scannedAt: "2026-12-02T18:00:01.000Z" }),
      scan({ clientScanId: "camera", method: "qr", scannedAt: "2026-12-02T18:00:09.000Z" }),
    ]);
    expect(result.winnerId).toBe("manual");
    expect(result.countsAsQr).toBe(false);
  });

  it("ignores scans that were not admissions", () => {
    const result = resolveAdmissions([
      scan({ clientScanId: "bad", admitted: false, scannedAt: "2026-12-02T18:00:00.000Z" }),
      scan({ clientScanId: "good", scannedAt: "2026-12-02T18:00:04.000Z" }),
    ]);
    expect(result.winnerId).toBe("good");
    expect(result.flagged).toEqual([]);
  });
});
