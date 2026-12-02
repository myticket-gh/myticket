import { afterEach, describe, expect, it, vi } from "vitest";

import { backupCode, FIXED_WINDOW, secondsLeft, timeWindow } from "@/lib/tickets/codec";
import { openTicketCode, sealTicketCode } from "@/lib/tickets/keys";

describe("ticket signing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("hides look-alike characters in the backup code", () => {
    const code = backupCode(() => new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(code).toHaveLength(8);
    expect(code.split("").every((char) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".includes(char))).toBe(true);
    expect(code).not.toMatch(/[01OI]/);
  });

  it("rejects a tampered code and a code two windows old", async () => {
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `test:${Buffer.alloc(32, 9).toString("base64url")}`);
    const sealed = await sealTicketCode({
      token: new Uint8Array(16).fill(4),
      revocation: 1,
      fixed: false,
      nowMs: 90_000,
      offsetMs: 0,
    });
    expect(sealed.window).toBe(timeWindow(90_000, 0));
    const intact = await openTicketCode(sealed.text, {
      publicKey: sealed.publicKey,
      revocation: 1,
      fixed: false,
      nowMs: 90_000,
      offsetMs: 0,
    });
    expect(intact.ok).toBe(true);

    const chars = sealed.text.split("");
    chars[10] = chars[10] === "A" ? "B" : "A";
    const tampered = chars.join("");
    const broken = await openTicketCode(tampered, {
      publicKey: sealed.publicKey,
      revocation: 1,
      fixed: false,
      nowMs: 90_000,
      offsetMs: 0,
    });
    expect(broken.ok).toBe(false);

    const stale = await openTicketCode(sealed.text, {
      publicKey: sealed.publicKey,
      revocation: 1,
      fixed: false,
      nowMs: 90_000 + 60_000,
      offsetMs: 0,
    });
    expect(stale.ok).toBe(false);

    const neighbour = await openTicketCode(sealed.text, {
      publicKey: sealed.publicKey,
      revocation: 1,
      fixed: false,
      nowMs: 90_000 + 30_000,
      offsetMs: 0,
    });
    expect(neighbour.ok).toBe(true);
  });

  it("keeps a fixed code valid later and uses the clock offset", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "prod");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `prod:${Buffer.alloc(32, 3).toString("base64url")}`);
    const sealed = await sealTicketCode({
      token: new Uint8Array(16).fill(8),
      revocation: 0,
      fixed: true,
      nowMs: 1_000,
      offsetMs: 0,
    });
    expect(sealed.window).toBe(FIXED_WINDOW);
    const later = await openTicketCode(sealed.text, {
      publicKey: sealed.publicKey,
      revocation: 0,
      fixed: true,
      nowMs: 9_999_000,
      offsetMs: 0,
    });
    expect(later.ok).toBe(true);
    expect(timeWindow(1_000, 45_000)).toBe(timeWindow(46_000, 0));
    expect(secondsLeft(1_000, 0)).toBe(29);
  });

  it("refuses the published all-0x07 stand-in key in staging and production", async () => {
    const standIn = Buffer.from(new Uint8Array(32).fill(7)).toString("base64url");
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "prod");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `prod:${standIn}`);
    await expect(
      sealTicketCode({
        token: new Uint8Array(16).fill(1),
        revocation: 0,
        fixed: false,
        nowMs: 0,
        offsetMs: 0,
      }),
    ).rejects.toThrow(/ticket_key_missing/);

    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "named-local");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `named-local:${standIn}`);
    await expect(
      sealTicketCode({
        token: new Uint8Array(16).fill(2),
        revocation: 0,
        fixed: false,
        nowMs: 0,
        offsetMs: 0,
      }),
    ).rejects.toThrow(/ticket_key_missing/);
  });

  it("refuses to seal in production without a wrapping key", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", "");
    await expect(
      sealTicketCode({
        token: new Uint8Array(16).fill(1),
        revocation: 0,
        fixed: false,
        nowMs: 0,
        offsetMs: 0,
      }),
    ).rejects.toThrow(/ticket_key_missing/);
  });
});
