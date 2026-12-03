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

function sliceBalanced(text: string, openIndex: number, open: string, close: string): string {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return text.slice(openIndex + 1, i);
    }
  }
  return text.slice(openIndex + 1);
}

/** The iterations value passed to each deriveBits call, or null when it is not `iterations: <expr>`. */
function deriveBitsIterations(text: string): Array<string | null> {
  const found: Array<string | null> = [];
  const needle = "deriveBits(";
  let from = 0;
  while (from < text.length) {
    const start = text.indexOf(needle, from);
    if (start < 0) break;
    const open = start + needle.length - 1;
    const call = sliceBalanced(text, open, "(", ")");
    const first = call.trimStart();
    const body = first.startsWith("{") ? sliceBalanced(first, 0, "{", "}") : first.split(",")[0];
    const match = body.match(/iterations\s*:\s*([^,}\n]+)/);
    found.push(match ? match[1].trim() : null);
    from = open + call.length + 1;
  }
  return found;
}

describe("backup hash on Workers", () => {
  it("keeps every PBKDF2 iteration count at or below 100000", () => {
    expect(BACKUP_KDF_ITERATIONS).toBeLessThanOrEqual(WORKERS_PBKDF2_CAP);
    const offenders: string[] = [];
    for (const file of sourceFiles(path.join(process.cwd(), "src"))) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/BACKUP_KDF_ITERATIONS\s*=\s*([^;\n]+)/g)) {
        const raw = match[1].trim();
        const literal = /^[0-9][0-9_]*$/.test(raw) ? Number(raw.replaceAll("_", "")) : Number.NaN;
        if (literal > WORKERS_PBKDF2_CAP || Number.isNaN(literal)) offenders.push(`${file}: ${match[0]}`);
      }
      deriveBitsIterations(text).forEach((iterations, index) => {
        if (iterations !== "BACKUP_KDF_ITERATIONS") {
          offenders.push(`${file}: deriveBits #${index + 1} iterations is ${iterations ?? "not the identifier"}`);
        }
      });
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
