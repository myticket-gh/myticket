import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const roots = ["src", "e2e", "tests", "scripts", "cloudflare"];
const allow = new Set(
  fs.readFileSync(path.join(root, "scripts/suppressions-allowlist.txt"), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#")),
);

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

const violations = [];
for (const name of roots) {
  for (const file of filesIn(path.join(root, name))) {
    const rel = path.relative(root, file);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      for (const pattern of patterns) {
        if (!pattern.re.test(line)) continue;
        const key = `${rel}:${index + 1}`;
        if ([...allow].some((entry) => entry.startsWith(key))) continue;
        violations.push(`${key} ${pattern.name}: ${line.trim()}`);
      }
    });
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} suppression(s) are not in scripts/suppressions-allowlist.txt`);
  process.exit(1);
}
console.log("suppressions: no new eslint-disable, ts-ignore, ts-expect-error, or explicit any");
