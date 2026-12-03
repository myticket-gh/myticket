import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { BACKUP_KDF_ITERATIONS, backupCodeHash, backupMatches, judgeBackup } from "@/lib/scanner/backup";

/** Hosted Cloudflare Workers reject PBKDF2 above this. workerd #1346. */
const WORKERS_PBKDF2_CAP = 100_000;

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) found.push(...sourceFiles(full));
    else if (/\.(ts|tsx|js|mjs)$/.test(entry)) found.push(full);
  }
  return found;
}

describe("backup hash on Workers", () => {
  it("keeps every PBKDF2 iteration count at or below 100000", () => {
    expect(BACKUP_KDF_ITERATIONS).toBeLessThanOrEqual(WORKERS_PBKDF2_CAP);
    const offenders: string[] = [];
    for (const file of sourceFiles(path.join(process.cwd(), "src"))) {
      const text = readFileSync(file, "utf8");
      if (!text.includes("PBKDF2") && !text.includes("BACKUP_KDF_ITERATIONS")) continue;
      for (const match of text.matchAll(/BACKUP_KDF_ITERATIONS\s*=\s*([0-9_]+)/g)) {
        const value = Number(match[1].replaceAll("_", ""));
        if (value > WORKERS_PBKDF2_CAP) offenders.push(`${file}: ${match[0]}`);
      }
      for (const match of text.matchAll(/iterations\s*[:=]\s*([0-9_]+)/g)) {
        const value = Number(match[1].replaceAll("_", ""));
        if (value > WORKERS_PBKDF2_CAP) offenders.push(`${file}: ${match[0]}`);
      }
      for (const match of text.matchAll(/\b([0-9][0-9_]{5,})\b/g)) {
        const value = Number(match[1].replaceAll("_", ""));
        if (value > WORKERS_PBKDF2_CAP) offenders.push(`${file}: ${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("stores pbkdf2-sha256 at 100000 rounds", async () => {
    const hash = await backupCodeHash("ticket-token-value", "ABCD2345");
    expect(hash.split("$")[1]).toBe("100000");
    expect(hash.startsWith("pbkdf2-sha256$100000$")).toBe(true);
  });

  it("still accepts the right code and rejects a wrong one", async () => {
    const token = "ticket-token-value";
    const hash = await backupCodeHash(token, "ABCD2345");
    expect(await backupMatches(hash, token, "ABCD2345")).toBe(true);
    expect(await backupMatches(hash, token, "ABCD2346")).toBe(false);
    const right = await judgeBackup({
      code: "ABCD2345",
      tickets: [{ token, holderName: "Ama Mensah", phoneLast4: "0142", backupCodeHash: hash, voided: false }],
      lock: { wrong: 0, lockedUntil: null },
      nowMs: Date.UTC(2026, 11, 2, 18, 0, 0),
      scans: [],
    });
    const wrong = await judgeBackup({
      code: "ABCD2346",
      tickets: [{ token, holderName: "Ama Mensah", phoneLast4: "0142", backupCodeHash: hash, voided: false }],
      lock: { wrong: 0, lockedUntil: null },
      nowMs: Date.UTC(2026, 11, 2, 18, 0, 0),
      scans: [],
    });
    expect(right.kind).toBe("valid");
    expect(wrong.kind).toBe("invalid");
    expect(wrong.admitted).toBe(false);
  });
});
