import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const root = path.resolve(argValue("--root") ?? repoRoot);
const today = argValue("--today") ?? new Date().toISOString().slice(0, 10);
const roots = ["src", "e2e", "tests", "scripts", "cloudflare"];

// Grandfathered Wave 2 allowlist rows predate until: dates. They expire together
// on 2027-12-31 unless a row later adds its own until: YYYY-MM-DD.
const GRANDFATHERED_UNTIL = "2027-12-31";
const GRANDFATHERED = new Set([
  "src/components/home/SellBand.tsx:3",
  "src/components/ui/PosterSlot.tsx:5",
  "src/components/event/EventView.tsx:202",
  "src/components/discover/EventCard.tsx:1",
  "src/components/home/EventCard.tsx:1",
  "src/components/home/Hero.tsx:1",
  "src/app/admin/mfa/enroll/admin-mfa-enroll-client.tsx:109",
]);

const allowlistPath = path.join(root, "scripts/suppressions-allowlist.txt");
const allowLines = fs.existsSync(allowlistPath)
  ? fs.readFileSync(allowlistPath, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
  : [];

const expiryViolations = [];
const allow = [];

for (const line of allowLines) {
  const keyMatch = line.match(/^(\S+:\d+)\b/);
  if (!keyMatch) {
    expiryViolations.push(`${line} is not a file:line allowlist entry`);
    continue;
  }
  const key = keyMatch[1];
  const untilMatch = line.match(/\buntil:\s*(\d{4}-\d{2}-\d{2})\b/);
  const grandfathered = GRANDFATHERED.has(key);
  if (!untilMatch && !grandfathered) {
    expiryViolations.push(`${key} is missing until: YYYY-MM-DD`);
    continue;
  }
  const until = untilMatch ? untilMatch[1] : GRANDFATHERED_UNTIL;
  if (until < today) {
    expiryViolations.push(`${key} expired on ${until}`);
    continue;
  }
  allow.push(key);
}

const patterns = [
  { name: "eslint-disable", re: /eslint-disable/ },
  { name: "ts-ignore", re: /@ts-ignore/ },
  { name: "ts-expect-error", re: /@ts-expect-error/ },
  {
    name: "explicit-any",
    re: new RegExp("(?<!expect\\.):\\s*any\\b|\\b" + "as" + " any\\b|<" + "any>"),
  },
];

function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "design") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesIn(full));
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name) && entry.name !== "check-suppressions.mjs") found.push(full);
  }
  return found;
}

const violations = [...expiryViolations];
for (const name of roots) {
  for (const file of filesIn(path.join(root, name))) {
    const rel = path.relative(root, file);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      for (const pattern of patterns) {
        if (!pattern.re.test(line)) continue;
        const key = `${rel}:${index + 1}`;
        if (allow.some((entry) => entry === key)) continue;
        violations.push(`${key} ${pattern.name}: ${line.trim()}`);
      }
    });
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  if (expiryViolations.length > 0) {
    console.error(`\n${expiryViolations.length} allowlist expiry problem(s)`);
  }
  const suppressionCount = violations.length - expiryViolations.length;
  if (suppressionCount > 0) {
    console.error(`\n${suppressionCount} suppression(s) are not in scripts/suppressions-allowlist.txt`);
  }
  process.exit(1);
}
console.log("suppressions: no new eslint-disable, ts-ignore, ts-expect-error, or explicit any");
