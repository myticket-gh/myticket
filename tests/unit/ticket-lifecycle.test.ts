import { describe, expect, it } from "vitest";

import { judgeQr, type PackTicket } from "@/lib/scanner/verify";
import { bytesToBase64Url } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";
import { scanDecision, transferDecision, type TicketUse } from "@/lib/tickets/lifecycle";

const now = Date.UTC(2026, 11, 2, 18, 0, 0);

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function factsFrom(rand: () => number): TicketUse {
  return {
    voided: rand() < 0.3,
    refunded: rand() < 0.3,
    admittedScans: Math.floor(rand() * 4),
  };
}

describe("ticket lifecycle", () => {
  it("admits a ticket once, refuses a transfer after use, and refuses both after a refund", () => {
    const rand = mulberry32(57);
    for (let i = 0; i < 80; i += 1) {
      const use = factsFrom(rand);
      const scan = scanDecision(use);
      const transfer = transferDecision(use);
      const clear = !use.voided && !use.refunded && use.admittedScans === 0;
      expect(scan === "admit").toBe(clear);
      expect(transfer === "allow").toBe(clear);
      if (use.refunded) {
        expect(scan).toBe("refunded");
        expect(transfer).toBe("not_valid");
      }
      if (use.admittedScans > 0 && !use.refunded && !use.voided) {
        expect(scan).toBe("already");
        expect(transfer).toBe("already_used");
      }
      const again = scanDecision({ ...use, admittedScans: use.admittedScans + 1 });
      expect(again).not.toBe("admit");
    }
  });

  it("judgeQr never admits a second scan or a voided ticket", async () => {
    const rand = mulberry32(23);
    for (let i = 0; i < 12; i += 1) {
      const keys = newTicketKey();
      const token = crypto.getRandomValues(new Uint8Array(16));
      const row: PackTicket = {
        token: bytesToBase64Url(token),
        publicKey: bytesToBase64Url(keys.publicKey),
        revocation: 0,
        fixedQr: false,
        holderName: "Ama Mensah",
        tierName: "General",
        voided: rand() < 0.5,
        phoneLast4: "0142",
        backupCodeHash: "hash",
        eventId: "event-1",
      };
      const qr = signWindow(keys.privateKey, token, Math.floor(now / 30_000), 0);
      const prior = rand() < 0.5;
      const first = await judgeQr({
        text: qr,
        eventId: "event-1",
        tickets: [row],
        nowMs: now,
        offsetMs: 0,
        scans: prior ? [{ token: row.token, admitted: true, scannedAt: "2026-12-02T18:00:00.000Z", verdict: "valid" }] : [],
      });
      expect(first.admitted).toBe(!row.voided && !prior);
      if (row.voided) expect(first.reason).toBe("Voided ticket");
      if (prior && !row.voided) expect(first.kind).toBe("already");
      const second = await judgeQr({
        text: qr,
        eventId: "event-1",
        tickets: [row],
        nowMs: now,
        offsetMs: 0,
        scans: [{ token: row.token, admitted: true, scannedAt: "2026-12-02T18:00:00.000Z", verdict: "valid" }],
      });
      expect(second.admitted).toBe(false);
    }
  });
});
