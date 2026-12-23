import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const repoRoot = path.resolve(__dirname, "../..");
const temps: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mt-static-"));
  temps.push(dir);
  return dir;
}

function write(root: string, rel: string, contents: string) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, contents);
}

function run(script: string, args: string[] = []) {
  return spawnSync(process.execPath, [path.join(repoRoot, "scripts", script), ...args], {
    encoding: "utf8",
    cwd: repoRoot,
  });
}

afterEach(() => {
  while (temps.length > 0) {
    const dir = temps.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Cloudflare Image unoptimized guard", () => {
  it("passes on current staging sources", () => {
    const result = run("check-image-unoptimized.mjs");
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("fails when a next/image Image omits unoptimized", () => {
    const root = tempDir();
    write(
      root,
      "src/components/BadCard.tsx",
      `import Image from "next/image";
export function BadCard() {
  return <Image src="/poster.png" alt="" width={80} height={80} />;
}
`,
    );
    const result = run("check-image-unoptimized.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/unoptimized/i);
    expect(`${result.stderr}${result.stdout}`).toContain("BadCard.tsx");
  });

  it("passes when Image includes unoptimized", () => {
    const root = tempDir();
    write(
      root,
      "src/components/GoodCard.tsx",
      `import Image from "next/image";
export function GoodCard() {
  return <Image src="/poster.png" alt="" width={80} height={80} unoptimized />;
}
`,
    );
    const result = run("check-image-unoptimized.mjs", ["--root", root]);
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("fails when Image sets unoptimized={false}", () => {
    const root = tempDir();
    write(
      root,
      "src/components/FalseCard.tsx",
      `import Image from "next/image";
export function FalseCard() {
  return <Image src="/poster.png" alt="" width={80} height={80} unoptimized={false} />;
}
`,
    );
    const result = run("check-image-unoptimized.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/unoptimized/i);
    expect(`${result.stderr}${result.stdout}`).toContain("FalseCard.tsx");
  });

  it("fails when an aliased NextImage import omits unoptimized", () => {
    const root = tempDir();
    write(
      root,
      "src/components/AliasCard.tsx",
      `import NextImage from "next/image";
export function AliasCard() {
  return <NextImage src="/poster.png" alt="" width={80} height={80} />;
}
`,
    );
    const result = run("check-image-unoptimized.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/unoptimized/i);
    expect(`${result.stderr}${result.stdout}`).toContain("AliasCard.tsx");
  });
});

describe("iPhone Safari input zoom guard", () => {
  it("passes on current staging CSS", () => {
    const result = run("check-input-zoom.mjs");
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("fails when an input rule sets font-size below 16px", () => {
    const root = tempDir();
    write(root, "src/styles/tokens.css", ":root { --fs-body: 16px; --fs-small: 14px; }\n");
    write(root, "src/styles/bad.css", "input, select, textarea { font-size: 14px; }\n");
    const result = run("check-input-zoom.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/16px/);
    expect(`${result.stderr}${result.stdout}`).toContain("bad.css");
  });

  it("fails when an input uses a token smaller than 16px", () => {
    const root = tempDir();
    write(root, "src/styles/tokens.css", ":root { --fs-body: 16px; --fs-small: 14px; }\n");
    write(root, "src/styles/bad-token.css", ".field input { font-size: var(--fs-small); }\n");
    const result = run("check-input-zoom.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toContain("bad-token.css");
  });

  it("allows checkbox and radio rules below 16px", () => {
    const root = tempDir();
    write(root, "src/styles/tokens.css", ":root { --fs-body: 16px; }\n");
    write(
      root,
      "src/styles/ok.css",
      `input[type="checkbox"], input[type="radio"], input[type="hidden"] { font-size: 12px; }
input, select, textarea { font-size: 16px; }
`,
    );
    const result = run("check-input-zoom.mjs", ["--root", root]);
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("fails when a nested @media input rule sets font-size below 16px", () => {
    const root = tempDir();
    write(root, "src/styles/tokens.css", ":root { --fs-body: 16px; }\n");
    write(
      root,
      "src/styles/nested-zoom.css",
      "@media (max-width: 600px) { input { font-size: 14px; } }\n",
    );
    const result = run("check-input-zoom.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toContain("nested-zoom.css");
    expect(`${result.stderr}${result.stdout}`).toMatch(/16px/);
  });

  it("fails when a class-only input selector sets font-size below 16px", () => {
    const root = tempDir();
    write(root, "src/styles/tokens.css", ":root { --fs-body: 16px; }\n");
    write(root, "src/styles/os-inline.css", ".os-inline { font-size: 14px; }\n");
    const result = run("check-input-zoom.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toContain("os-inline.css");
    expect(`${result.stderr}${result.stdout}`).toMatch(/os-inline/);
  });

  it("allows placeholder pseudo-element rules below 16px", () => {
    const root = tempDir();
    write(root, "src/styles/tokens.css", ":root { --fs-body: 16px; }\n");
    write(root, "src/styles/placeholder.css", "input::placeholder { font-size: 12px; }\n");
    const result = run("check-input-zoom.mjs", ["--root", root]);
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });
});

describe("scoped .hm-root token guard", () => {
  it("passes on current staging CSS", () => {
    const result = run("check-hm-root-tokens.mjs");
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("fails when bare .hm-root remaps homepage D1 surface tokens", () => {
    const root = tempDir();
    write(
      root,
      "src/styles/home.css",
      `.hm-root { --hm-page: #f7f7f7; }
.hm-root.hm-home { --hm-page: var(--bg-page); --hm-grad: var(--hero-wash); }
`,
    );
    write(root, "src/styles/leak.css", ".hm-root { --bg-page: #ffffff; --hm-page: var(--bg-page); }\n");
    const result = run("check-hm-root-tokens.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toContain("leak.css");
  });

  it("allows D1 homepage tokens on .hm-root.hm-home and in tokens.css", () => {
    const root = tempDir();
    write(root, "src/styles/tokens.css", ":root { --bg-page: #f8f8f8; --hm-page: var(--bg-page); }\n");
    write(
      root,
      "src/styles/home.css",
      `.hm-root { --hm-page: #f7f7f7; }
.hm-root.hm-home { --hm-page: var(--bg-page); --bg-page: #f8f8f8; }
:root[data-theme="dark"] .hm-root.hm-home { --hm-page: var(--bg-page); }
`,
    );
    const result = run("check-hm-root-tokens.mjs", ["--root", root]);
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("fails when a nested @media bare .hm-root rule remaps homepage D1 tokens", () => {
    const root = tempDir();
    write(
      root,
      "src/styles/nested-home.css",
      "@media (min-width: 768px) { .hm-root { --hero-wash: none; } }\n",
    );
    const result = run("check-hm-root-tokens.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toContain("nested-home.css");
    expect(`${result.stderr}${result.stdout}`).toMatch(/hero-wash/);
  });

  it("fails when .hm-root:not(.hm-home) remaps homepage D1 tokens", () => {
    const root = tempDir();
    write(
      root,
      "src/styles/not-home.css",
      ".hm-root:not(.hm-home) { --hero-wash: none; --bg-page: #ffffff; }\n",
    );
    const result = run("check-hm-root-tokens.mjs", ["--root", root]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toContain("not-home.css");
    expect(`${result.stderr}${result.stdout}`).toMatch(/hm-root:not/);
  });
});

describe("expiring suppressions guard", () => {
  it("passes on the current allowlist", () => {
    const result = run("check-suppressions.mjs");
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("fails a new allowlist entry that has no until date", () => {
    const root = tempDir();
    write(root, "src/ok.ts", "export const n = 1;\n");
    write(
      root,
      "scripts/suppressions-allowlist.txt",
      "src/ok.ts:1 until: 2027-06-30 new suppression without a real disable is unused\nsrc/new.ts:4 missing expiry\n",
    );
    const result = run("check-suppressions.mjs", ["--root", root, "--today", "2026-12-23"]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/until/i);
  });

  it("fails an allowlist entry whose until date has expired", () => {
    const root = tempDir();
    write(root, "src/ok.ts", "export const n = 1;\n");
    write(
      root,
      "scripts/suppressions-allowlist.txt",
      "src/expired.ts:2 until: 2026-01-01 leftover disable\n",
    );
    const result = run("check-suppressions.mjs", ["--root", root, "--today", "2026-12-23"]);
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/expired/i);
  });

  it("passes a new allowlist entry with a future until date", () => {
    const root = tempDir();
    write(root, "src/ok.ts", "export const n = 1;\n");
    write(
      root,
      "scripts/suppressions-allowlist.txt",
      "src/future.ts:8 until: 2027-06-30 temporary disable\n",
    );
    const result = run("check-suppressions.mjs", ["--root", root, "--today", "2026-12-23"]);
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });
});
