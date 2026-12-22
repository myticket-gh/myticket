import { describe, expect, it } from "vitest";

import { BACKUP_ALPHABET } from "@/lib/tickets/codec";
import { backupCodeHash, judgeBackup, noteWrongBackup, type BackupLock } from "@/lib/scanner/backup";
import { judgeQr, type PackTicket } from "@/lib/scanner/verify";
import { bytesToBase64Url } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";
import { base64UrlToBytes } from "@/lib/tickets/codec";

const now = Date.UTC(2026, 11, 2, 18, 0, 0);

describe("backup codes", () => {
  it("uses the keypad alphabet with no look-alike characters", () => {
    expect(BACKUP_ALPHABET).not.toMatch(/[01OI]/);
    expect(BACKUP_ALPHABET).toHaveLength(32);
  });

  it("uses a slow salted hash so a copied pack cannot be searched like a bare sha-256", async () => {
    const token = "ticket-token-value";
    const first = await backupCodeHash(token, "ABCD2345");
    const second = await backupCodeHash(token, "ABCD2345");
    const fast = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${token}\nABCD2345`)));
    expect(first).not.toBe(bytesToBase64Url(fast));
    expect(first).not.toBe(second);
    expect(first.startsWith("pbkdf2-sha256$")).toBe(true);
    const verdict = await judgeBackup({
      code: "ABCD2345",
      tickets: [{ token, holderName: "Ama Mensah", phoneLast4: "0142", backupCodeHash: first, voided: false }],
      lock: { wrong: 0, lockedUntil: null },
      nowMs: now,
      scans: [],
    });
    expect(verdict.kind).toBe("valid");
    expect(verdict.countsAsQr).toBe(false);
  });

  it("matches a code offline from the hash and shows the last 4", async () => {
    const token = "ticket-token-value";
    const hash = await backupCodeHash(token, "ABCD2345");
    const verdict = await judgeBackup({
      code: "abcd2345",
      tickets: [
        {
          token,
          holderName: "Ama Mensah",
          phoneLast4: "0142",
          backupCodeHash: hash,
          voided: false,
        },
      ],
      lock: { wrong: 0, lockedUntil: null },
      nowMs: now,
      scans: [],
    });
    expect(verdict.kind).toBe("valid");
    expect(verdict.method).toBe("backup");
    expect(verdict.countsAsQr).toBe(false);
    expect(verdict.holderName).toBe("Ama Mensah");
    expect(verdict.phoneLast4).toBe("0142");
    expect(verdict.token).toBe(token);
    expect(JSON.stringify(verdict)).not.toContain("+233");
  });

  it("returns the matched Guest of ticket token when siblings share a holder name", async () => {
    const firstHash = await backupCodeHash("guest-token-1", "ABCD2345");
    const secondHash = await backupCodeHash("guest-token-2", "EFGH6789");
    const tickets = [
      {
        token: "guest-token-1",
        holderName: "Guest of Ama Mensah",
        phoneLast4: "0142",
        backupCodeHash: firstHash,
        voided: false,
      },
      {
        token: "guest-token-2",
        holderName: "Guest of Ama Mensah",
        phoneLast4: "0142",
        backupCodeHash: secondHash,
        voided: false,
      },
    ];
    const verdict = await judgeBackup({
      code: "EFGH6789",
      tickets,
      lock: { wrong: 0, lockedUntil: null },
      nowMs: now,
      scans: [],
    });
    expect(verdict.kind).toBe("valid");
    expect(verdict.holderName).toBe("Guest of Ama Mensah");
    expect(verdict.token).toBe("guest-token-2");
    expect(tickets.find((ticket) => ticket.holderName === verdict.holderName)?.token).toBe("guest-token-1");
  });

  it("locks code entry after five wrong codes and still allows a QR", async () => {
    let lock: BackupLock = { wrong: 0, lockedUntil: null };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = noteWrongBackup(lock, now);
      lock = result.lock;
    }
    expect(lock.lockedUntil).toBe(now + 5 * 60 * 1000);
    const blocked = await judgeBackup({
      code: "ABCD2345",
      tickets: [{ token: "t", holderName: "Ama", phoneLast4: "0142", backupCodeHash: await backupCodeHash("t", "ABCD2345"), voided: false }],
      lock,
      nowMs: now + 1000,
      scans: [],
    });
    expect(blocked.kind).toBe("invalid");
    expect(blocked.reason).toBe("Code entry locked");
    expect(blocked.admitted).toBe(false);

    const keys = newTicketKey();
    const row: PackTicket = {
      token: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16))),
      publicKey: bytesToBase64Url(keys.publicKey),
      revocation: 0,
      fixedQr: false,
      holderName: "Ama",
      tierName: "General",
      voided: false,
      phoneLast4: "0142",
      backupCodeHash: "hash",
      eventId: "event-1",
    };
    const text = signWindow(keys.privateKey, base64UrlToBytes(row.token), Math.floor(now / 30_000), 0);
    const qr = await judgeQr({ text, eventId: "event-1", tickets: [row], nowMs: now, offsetMs: 0, scans: [] });
    expect(qr.kind).toBe("valid");
  });

  it("checks a 5000 ticket pack with a handful of hashes", async () => {
    const code = "ABCD2345";
    const match = await backupCodeHash("ticket-0", code);
    const other = await backupCodeHash("ticket-other", "ZZZZZZZZ");
    const tickets = Array.from({ length: 5000 }, (_, index) => ({
      token: index === 0 ? "ticket-0" : `ticket-${index}`,
      holderName: `Guest ${index}`,
      phoneLast4: "0000",
      backupCodeHash: index === 0 ? `${match}$AB` : `${other}$ZZ`,
      voided: false,
    }));
    let hashes = 0;
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (async (...args: Parameters<SubtleCrypto["deriveBits"]>) => {
      hashes += 1;
      if (hashes === 1) return original(...args);
      return new ArrayBuffer(32);
    }) as SubtleCrypto["deriveBits"];
    try {
      const started = performance.now();
      const verdict = await judgeBackup({
        code,
        tickets,
        lock: { wrong: 0, lockedUntil: null },
        nowMs: now,
        scans: [],
      });
      expect(verdict.kind).toBe("valid");
      expect(hashes).toBeLessThanOrEqual(8);
      expect(performance.now() - started).toBeLessThan(1000);
    } finally {
      crypto.subtle.deriveBits = original;
    }
  });

  it("does not hash a one character code", async () => {
    const token = "ticket-token-value";
    const hash = await backupCodeHash(token, "ABCD2345");
    let hashes = 0;
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (async (...args: Parameters<SubtleCrypto["deriveBits"]>) => {
      hashes += 1;
      return original(...args);
    }) as SubtleCrypto["deriveBits"];
    try {
      const verdict = await judgeBackup({
        code: "A",
        tickets: [{ token, holderName: "Ama", phoneLast4: "0142", backupCodeHash: hash, voided: false }],
        lock: { wrong: 0, lockedUntil: null },
        nowMs: now,
        scans: [],
      });
      expect(hashes).toBe(0);
      expect(verdict.admitted).toBe(false);
    } finally {
      crypto.subtle.deriveBits = original;
    }
  });

  it("rejects a backup hash that has no prefix", async () => {
    const token = "ticket-token-value";
    const full = await backupCodeHash(token, "ABCD2345");
    const bare = full.split("$").slice(0, 4).join("$");
    let hashes = 0;
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (async (...args: Parameters<SubtleCrypto["deriveBits"]>) => {
      hashes += 1;
      return original(...args);
    }) as SubtleCrypto["deriveBits"];
    try {
      const verdict = await judgeBackup({
        code: "ABCD2345",
        tickets: [{ token, holderName: "Ama", phoneLast4: "0142", backupCodeHash: bare, voided: false }],
        lock: { wrong: 0, lockedUntil: null },
        nowMs: now,
        scans: [],
      });
      expect(verdict.kind).toBe("invalid");
      expect(hashes).toBe(0);
    } finally {
      crypto.subtle.deriveBits = original;
    }
  });

  it("unlocks after five minutes", () => {
    const locked = noteWrongBackup({ wrong: 4, lockedUntil: null }, now).lock;
    const later = noteWrongBackup(locked, now + 5 * 60 * 1000);
    expect(later.lock.wrong).toBe(1);
    expect(later.lock.lockedUntil).toBeNull();
  });
});
