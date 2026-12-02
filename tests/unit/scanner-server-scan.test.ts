import { describe, expect, it } from "vitest";

import { CLOCK_SKEW_MS, verifySyncScan } from "@/lib/scanner/server-scan";
import { bytesToBase64Url } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";
import { backupCodeHash } from "@/lib/scanner/backup";

const proofKey = "test-gate-proof-key";
const eventId = "event-1";

function ticket(partial: { token: string; publicKey: string; voided?: boolean; fixedQr?: boolean; backupCodeHash?: string }) {
  return {
    token: partial.token,
    publicKey: partial.publicKey,
    revocation: 0,
    fixedQr: partial.fixedQr ?? false,
    voided: partial.voided ?? false,
    eventId,
    backupCodeHash: partial.backupCodeHash ?? "",
  };
}

describe("server scan verification", () => {
  it("does not admit a forged unsigned scan dated 2000-01-01", async () => {
    const keys = newTicketKey();
    const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
    const decision = await verifySyncScan({
      scan: {
        clientScanId: "forged-ancient",
        token,
        method: "qr",
        verdict: "valid",
        scannedAt: "2000-01-01T00:00:00.000Z",
        qr: "not-a-real-code",
      },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: Date.UTC(2026, 11, 2, 3, 30, 0),
      proofKey,
      eventStartsAtMs: Date.UTC(2026, 11, 2, 0, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 11, 2, 23, 0, 0),
    });
    expect(decision.admitted).toBe(false);
    expect(decision.countsAsQr).toBe(false);
    expect(decision.scannedAt).not.toContain("2000-");
    expect(decision.proof).toBe("");
  });

  it("never admits a voided ticket, even with a real signature", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const now = Date.UTC(2026, 11, 2, 3, 30, 0);
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(now / 30_000), 0);
    const decision = await verifySyncScan({
      scan: { clientScanId: "voided-real", token, method: "qr", verdict: "valid", scannedAt: new Date(now).toISOString(), qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey), voided: true }),
      eventId,
      serverNowMs: now,
      proofKey,
    });
    expect(decision.admitted).toBe(false);
    expect(decision.countsAsQr).toBe(false);
  });

  it("sets counts_as_qr only when the server verified a qr signature", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const now = Date.UTC(2026, 11, 2, 3, 30, 0);
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(now / 30_000), 0);
    const unsigned = await verifySyncScan({
      scan: { clientScanId: "unsigned", token, method: "qr", verdict: "valid", scannedAt: new Date(now).toISOString() },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: now,
      proofKey,
    });
    expect(unsigned.countsAsQr).toBe(false);
    expect(unsigned.admitted).toBe(false);
    const signed = await verifySyncScan({
      scan: { clientScanId: "signed", token, method: "qr", scannedAt: new Date(now).toISOString(), qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: now,
      proofKey,
    });
    expect(signed.admitted).toBe(true);
    expect(signed.countsAsQr).toBe(true);
    expect(signed.signatureOk).toBe(true);
    expect(signed.proof).toMatch(/^[0-9a-f]{64}$/);
  });

  it("keeps a client time inside the skew and clamps a time outside it", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const now = Date.UTC(2026, 11, 2, 3, 30, 0);
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(now / 30_000), 0);
    const inside = new Date(now - 30_000).toISOString();
    const kept = await verifySyncScan({
      scan: { clientScanId: "kept", token, method: "qr", scannedAt: inside, qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: now,
      proofKey,
    });
    expect(kept.scannedAt).toBe(inside);
    expect(CLOCK_SKEW_MS).toBe(2 * 60 * 1000);
    const clamped = await verifySyncScan({
      scan: { clientScanId: "clamped", token, method: "qr", scannedAt: "2000-01-01T00:00:00.000Z", qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: now,
      proofKey,
      eventStartsAtMs: Date.UTC(2026, 11, 2, 0, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 11, 2, 23, 0, 0),
    });
    expect(clamped.admitted).toBe(false);
    expect(clamped.scannedAt).not.toContain("2000-");
    expect(clamped.proof).toBe("");
  });

  it("verifies a backup code on the server and does not count it as a qr scan", async () => {
    const token = "backup-token";
    const hash = await backupCodeHash(token, "ABCD2345");
    const now = Date.UTC(2026, 11, 2, 3, 30, 0);
    const claimed = await verifySyncScan({
      scan: { clientScanId: "claim", token, method: "backup", verdict: "valid", scannedAt: new Date(now).toISOString() },
      ticket: ticket({ token, publicKey: "pk", backupCodeHash: hash }),
      eventId,
      serverNowMs: now,
      proofKey,
    });
    expect(claimed.admitted).toBe(false);
    expect(claimed.countsAsQr).toBe(false);
    const checked = await verifySyncScan({
      scan: {
        clientScanId: "code",
        token,
        method: "backup",
        scannedAt: new Date(now).toISOString(),
        backupCode: "abcd2345",
      },
      ticket: ticket({ token, publicKey: "pk", backupCodeHash: hash }),
      eventId,
      serverNowMs: now,
      proofKey,
    });
    expect(checked.admitted).toBe(true);
    expect(checked.countsAsQr).toBe(false);
    expect(checked.signatureOk).toBe(false);
  });

  it("admits a rotating QR at the phone's 18:00 scan when the server receives it at 21:00", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const scannedAt = Date.UTC(2026, 11, 1, 18, 0, 0);
    const serverNow = Date.UTC(2026, 11, 1, 21, 0, 0);
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(scannedAt / 30_000), 0);
    const input = {
      scan: { clientScanId: "evening", token, method: "qr" as const, scannedAt: new Date(scannedAt).toISOString(), qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: serverNow,
      proofKey,
      redeemedAtMs: Date.UTC(2026, 11, 1, 17, 0, 0),
      eventStartsAtMs: Date.UTC(2026, 11, 1, 16, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 11, 1, 23, 0, 0),
    };
    const decision = await verifySyncScan(input);
    expect(decision.admitted).toBe(true);
    expect(decision.countsAsQr).toBe(true);
    expect(decision.scannedAt).toBe(new Date(scannedAt).toISOString());
  });

  it("rejects a scan from before the phone opened the list", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const serverNow = Date.UTC(2026, 11, 1, 18, 0, 20);
    const scannedAt = serverNow - 20_000;
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(scannedAt / 30_000), 0);
    const decision = await verifySyncScan({
      scan: { clientScanId: "early", token, method: "qr", scannedAt: new Date(scannedAt).toISOString(), qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: serverNow,
      proofKey,
      redeemedAtMs: serverNow,
      eventStartsAtMs: Date.UTC(2026, 11, 1, 16, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 11, 1, 23, 0, 0),
    });
    expect(decision.admitted).toBe(false);
    expect(decision.reason).toBe("Before this phone opened the list");
  });

  it("rejects a scan after the event has been over for 24 hours", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const serverNow = Date.UTC(2026, 11, 2, 21, 0, 0);
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(serverNow / 30_000), 0);
    const decision = await verifySyncScan({
      scan: { clientScanId: "late", token, method: "qr", scannedAt: new Date(serverNow).toISOString(), qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: serverNow,
      proofKey,
      redeemedAtMs: Date.UTC(2026, 11, 1, 12, 0, 0),
      eventStartsAtMs: Date.UTC(2026, 11, 1, 16, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 11, 1, 18, 0, 0),
    });
    expect(decision.admitted).toBe(false);
    expect(decision.reason).toBe("Outside the event");
  });

  it("rejects a scan dated after the server clock", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const serverNow = Date.UTC(2026, 11, 1, 18, 0, 0);
    const scannedAt = serverNow + 10 * 60 * 1000;
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(scannedAt / 30_000), 0);
    const decision = await verifySyncScan({
      scan: { clientScanId: "future", token, method: "qr", scannedAt: new Date(scannedAt).toISOString(), qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId,
      serverNowMs: serverNow,
      proofKey,
      redeemedAtMs: Date.UTC(2026, 11, 1, 17, 0, 0),
      eventStartsAtMs: Date.UTC(2026, 11, 1, 16, 0, 0),
      eventEndsAtMs: Date.UTC(2026, 11, 1, 23, 0, 0),
    });
    expect(decision.admitted).toBe(false);
    expect(decision.reason).toBe("After the server clock");
  });

  it("refuses a ticket from another event", async () => {
    const keys = newTicketKey();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(16));
    const token = bytesToBase64Url(tokenBytes);
    const now = Date.UTC(2026, 11, 2, 3, 30, 0);
    const qr = signWindow(keys.privateKey, tokenBytes, Math.floor(now / 30_000), 0);
    const decision = await verifySyncScan({
      scan: { clientScanId: "other", token, method: "qr", verdict: "valid", scannedAt: new Date(now).toISOString(), qr },
      ticket: ticket({ token, publicKey: bytesToBase64Url(keys.publicKey) }),
      eventId: "event-2",
      serverNowMs: now,
      proofKey,
    });
    expect(decision.admitted).toBe(false);
  });
});
