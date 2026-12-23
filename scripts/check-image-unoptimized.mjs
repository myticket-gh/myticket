import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const root = path.resolve(argValue("--root") ?? repoRoot);
const srcRoot = path.join(root, "src");

function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesIn(full));
    else if (/\.(tsx|jsx|ts|js)$/.test(entry.name)) found.push(full);
  }
  return found;
}

function openingTags(source) {
  const tags = [];
  const re = /<Image\b/g;
  let match;
  while ((match = re.exec(source))) {
    if (source.startsWith("<ImageIcon", match.index)) continue;
    let i = match.index + "<Image".length;
    let depth = 0;
    let quote = null;
    while (i < source.length) {
      const ch = source[i];
      if (quote) {
        if (ch === "\\" && quote !== "`") {
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i += 1;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
        i += 1;
        continue;
      }
      if (ch === "{") {
        depth += 1;
        i += 1;
        continue;
      }
      if (ch === "}") {
        depth = Math.max(0, depth - 1);
        i += 1;
        continue;
      }
      if (ch === ">" && depth === 0) {
        tags.push({ start: match.index, text: source.slice(match.index, i + 1) });
        break;
      }
      i += 1;
    }
  }
  return tags;
}

function lineOf(source, index) {
  return source.slice(0, index).split("\n").length;
}

const violations = [];
for (const file of filesIn(srcRoot)) {
  const source = fs.readFileSync(file, "utf8");
  if (!source.includes("next/image") && !source.includes("<Image")) continue;
  const importsImage = /from\s+["']next\/image["']/.test(source) || /require\(\s*["']next\/image["']\s*\)/.test(source);
  if (!importsImage) continue;
  for (const tag of openingTags(source)) {
    if (/\bunoptimized\b/.test(tag.text)) continue;
    const rel = path.relative(root, file);
    violations.push(`${rel}:${lineOf(source, tag.start)} next/image <Image> is missing unoptimized`);
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} next/image <Image> usage(s) omit unoptimized`);
  process.exit(1);
}
console.log("image-unoptimized: every next/image <Image> in src/ sets unoptimized");
