import { describe, expect, it } from "vitest";

import { findGuests } from "@/lib/scanner/lookup";
import { verifySyncScan } from "@/lib/scanner/server-scan";

const guests = [
  { token: "a", holderName: "Akosua Adwoa Ọkọ", phoneLast4: "0142", tierName: "General" },
  { token: "b", holderName: "فاطمة", phoneLast4: "2204", tierName: "General" },
  { token: "c", holderName: "王伟", phoneLast4: "8891", tierName: "General" },
];

describe("gate lookup", () => {
  it("finds a guest by the last phone digits and keeps non-Latin names", () => {
    expect(findGuests(guests, "0142").map((guest) => guest.holderName)).toEqual(["Akosua Adwoa Ọkọ"]);
    expect(findGuests(guests, "فاطمة").map((guest) => guest.holderName)).toEqual(["فاطمة"]);
    expect(findGuests(guests, "王伟").map((guest) => guest.holderName)).toEqual(["王伟"]);
  });

  it("records a name check-in as a manual scan", async () => {
    const now = Date.UTC(2026, 11, 2, 3, 40, 0);
    const decision = await verifySyncScan({
      scan: { clientScanId: "manual-1", token: "a", method: "name", scannedAt: new Date(now).toISOString() },
      ticket: {
        token: "a",
        publicKey: "pk",
        revocation: 0,
        fixedQr: false,
        voided: false,
        eventId: "event-1",
        backupCodeHash: "",
      },
      eventId: "event-1",
      serverNowMs: now,
      proofKey: "test-gate-proof-key",
    });
    expect(decision.admitted).toBe(true);
    expect(decision.method).toBe("name");
    expect(decision.countsAsQr).toBe(false);
  });
});
