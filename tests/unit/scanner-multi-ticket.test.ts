import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { base64UrlToBytes, bytesToBase64Url } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";
import { judgeQr, type LocalScan, type PackTicket } from "@/lib/scanner/verify";

const now = Date.UTC(2026, 11, 2, 18, 0, 0);

function ticket(over: Partial<PackTicket> = {}): PackTicket {
  const { publicKey } = newTicketKey();
  return {
    token: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16))),
    publicKey: bytesToBase64Url(publicKey),
    revocation: 0,
    fixedQr: false,
    holderName: "Guest of Ama Mensah",
    tierName: "General",
    voided: false,
    phoneLast4: "0142",
    backupCodeHash: "hash",
    eventId: "event-1",
    ...over,
  };
}

function signed(row: PackTicket, privateKey: Uint8Array, window: number): string {
  return signWindow(privateKey, base64UrlToBytes(row.token), window, row.revocation);
}

function recordScan(scans: LocalScan[], token: string): LocalScan[] {
  return [...scans, { token, admitted: true, scannedAt: new Date(now).toISOString(), verdict: "valid" }];
}

describe("judgeQr token identity", () => {
  it("returns the exact verified token on a valid scan", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey) });
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000));
    const verdict = await judgeQr({ text, eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(verdict.kind).toBe("valid");
    expect(verdict.token).toBe(row.token);
  });

  it("returns the exact token when the same ticket is scanned again", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey) });
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000));
    const verdict = await judgeQr({
      text,
      eventId: "event-1",
      tickets: [row],
      nowMs: now,
      offsetMs: 0,
      scans: [{ token: row.token, admitted: true, scannedAt: "2026-12-02T18:00:00.000Z", verdict: "valid" }],
    });
    expect(verdict.kind).toBe("already");
    expect(verdict.token).toBe(row.token);
  });

  it("checks in the scanned guest ticket without marking sibling Guest of tickets", async () => {
    const firstKeys = newTicketKey();
    const secondKeys = newTicketKey();
    const first = ticket({
      publicKey: bytesToBase64Url(firstKeys.publicKey),
      holderName: "Guest of Ama Mensah",
      phoneLast4: "0142",
    });
    const second = ticket({
      publicKey: bytesToBase64Url(secondKeys.publicKey),
      holderName: "Guest of Ama Mensah",
      phoneLast4: "0142",
    });
    const tickets = [first, second];
    const secondText = signed(second, secondKeys.privateKey, Math.floor(now / 30_000));
    const firstText = signed(first, firstKeys.privateKey, Math.floor(now / 30_000));

    const scanned = await judgeQr({
      text: secondText,
      eventId: "event-1",
      tickets,
      nowMs: now,
      offsetMs: 0,
      scans: [],
    });
    expect(scanned.kind).toBe("valid");
    expect(scanned.holderName).toBe("Guest of Ama Mensah");
    expect(scanned.token).toBe(second.token);
    expect(scanned.token).not.toBe(first.token);

    const nameMatched = tickets.find((item) => item.holderName === scanned.holderName)?.token;
    expect(nameMatched).toBe(first.token);

    const scans = recordScan([], scanned.token ?? "");
    expect(scans.map((scan) => scan.token)).toEqual([second.token]);

    const sibling = await judgeQr({
      text: firstText,
      eventId: "event-1",
      tickets,
      nowMs: now,
      offsetMs: 0,
      scans,
    });
    expect(sibling.kind).toBe("valid");
    expect(sibling.token).toBe(first.token);
    expect(sibling.admitted).toBe(true);

    const replay = await judgeQr({
      text: secondText,
      eventId: "event-1",
      tickets,
      nowMs: now,
      offsetMs: 0,
      scans,
    });
    expect(replay.kind).toBe("already");
    expect(replay.token).toBe(second.token);
  });

  it("keeps ScannerApp recording the verdict token instead of matching holderName", () => {
    const source = readFileSync("src/components/scanner/ScannerApp.tsx", "utf8");
    expect(source).toContain("next.token");
    expect(source).not.toMatch(/next\.holderName === ticket\.holderName/);
    expect(source).not.toMatch(/ticket\.holderName === next\.holderName/);
    expect(source).toContain('role="alert"');
  });

  it("keeps LiveDoor recording the backup verdict token instead of matching holderName", () => {
    const source = readFileSync("src/components/scanner/LiveDoor.tsx", "utf8");
    expect(source).toContain("next.token");
    expect(source).not.toMatch(/item\.holderName === next\.holderName/);
  });
});
