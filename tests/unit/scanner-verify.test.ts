import { describe, expect, it } from "vitest";

import { FIXED_WINDOW, base64UrlToBytes, bytesToBase64Url } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";
import { judgeQr, type PackTicket } from "@/lib/scanner/verify";

const now = Date.UTC(2026, 11, 2, 18, 0, 0);

function ticket(over: Partial<PackTicket> = {}): PackTicket {
  const { publicKey } = newTicketKey();
  return {
    token: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16))),
    publicKey: bytesToBase64Url(publicKey),
    revocation: 0,
    fixedQr: false,
    holderName: "Ama Mensah",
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

describe("judgeQr", () => {
  it("accepts a current rotating code in under a second", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey) });
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000));
    const started = performance.now();
    const verdict = await judgeQr({ text, eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(performance.now() - started).toBeLessThan(1000);
    expect(verdict.kind).toBe("valid");
    expect(verdict.title).toBe("VALID");
    expect(verdict.admitted).toBe(true);
    expect(verdict.countsAsQr).toBe(true);
    expect(verdict.holderName).toBe("Ama Mensah");
  });

  it("rejects a code flipped at index 10", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey) });
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000));
    const chars = text.split("");
    chars[10] = chars[10] === "A" ? "B" : "A";
    const verdict = await judgeQr({
      text: chars.join(""),
      eventId: "event-1",
      tickets: [row],
      nowMs: now,
      offsetMs: 0,
      scans: [],
    });
    expect(verdict.kind).not.toBe("valid");
    expect(verdict.admitted).toBe(false);
    expect(verdict.countsAsQr).toBe(false);
  });

  it("says edited ticket when the signature is changed", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey) });
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000));
    const chars = text.split("");
    chars[40] = chars[40] === "A" ? "B" : "A";
    const verdict = await judgeQr({ text: chars.join(""), eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(verdict.kind).toBe("invalid");
    expect(verdict.reason).toBe("Edited ticket");
  });

  it("says wrong event when the token is not in this pack", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey) });
    const other = ticket();
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000));
    const verdict = await judgeQr({ text, eventId: "event-1", tickets: [other], nowMs: now, offsetMs: 0, scans: [] });
    expect(verdict.kind).toBe("wrong");
    expect(verdict.reason).toBe("Wrong event");
  });

  it("says code too old when the window has expired", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey) });
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000) - 3);
    const verdict = await judgeQr({ text, eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(verdict.kind).toBe("invalid");
    expect(verdict.reason).toBe("Code too old");
  });

  it("says voided ticket when the pack marks the ticket void", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey), voided: true });
    const text = signed(row, keys.privateKey, Math.floor(now / 30_000));
    const verdict = await judgeQr({ text, eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(verdict.kind).toBe("invalid");
    expect(verdict.reason).toBe("Voided ticket");
  });

  it("says already scanned with the first time", async () => {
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
    expect(verdict.title).toBe("ALREADY SCANNED");
    expect(verdict.firstScannedAt).toBe("2026-12-02T18:00:00.000Z");
    expect(verdict.admitted).toBe(false);
  });

  it("rejects a code signed by the previous key", async () => {
    const oldKeys = newTicketKey();
    const nextKeys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(nextKeys.publicKey), revocation: 1 });
    const text = signWindow(oldKeys.privateKey, base64UrlToBytes(row.token), Math.floor(now / 30_000), 0);
    const verdict = await judgeQr({ text, eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(verdict.kind).toBe("invalid");
    expect(verdict.admitted).toBe(false);
  });

  it("accepts a fixed QR once", async () => {
    const keys = newTicketKey();
    const row = ticket({ publicKey: bytesToBase64Url(keys.publicKey), fixedQr: true });
    const text = signed(row, keys.privateKey, FIXED_WINDOW);
    const verdict = await judgeQr({ text, eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(verdict.kind).toBe("valid");
  });
});
