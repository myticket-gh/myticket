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

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function nextImageBindings(source) {
  const names = new Set();
  for (const match of source.matchAll(/import\s+([A-Za-z_$][\w$]*)\s*(?:,\s*\{[^}]*\})?\s+from\s+["']next\/image["']/g)) {
    names.add(match[1]);
  }
  for (const match of source.matchAll(/import\s+\{([^}]*)\}\s+from\s+["']next\/image["']/g)) {
    for (const spec of match[1].split(",")) {
      const named = spec.trim().match(/^(?:default\s+as\s+)?([A-Za-z_$][\w$]*)$/);
      if (named && named[1] !== "default") names.add(named[1]);
      const aliased = spec.trim().match(/^default\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (aliased) names.add(aliased[1]);
    }
  }
  for (const match of source.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*require\(\s*["']next\/image["']\s*\)/g)) {
    names.add(match[1]);
  }
  return [...names];
}

function openingTags(source, binding) {
  const tags = [];
  const re = new RegExp(`<${escapeRegExp(binding)}\\b`, "g");
  let match;
  while ((match = re.exec(source))) {
    let i = match.index + binding.length + 1;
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

function hasEnabledUnoptimized(tagText) {
  if (/\bunoptimized\s*=\s*\{\s*false\s*\}/.test(tagText)) return false;
  if (/\bunoptimized\s*=\s*["']false["']/.test(tagText)) return false;
  return /\bunoptimized\b/.test(tagText);
}

function lineOf(source, index) {
  return source.slice(0, index).split("\n").length;
}

const violations = [];
for (const file of filesIn(srcRoot)) {
  const source = fs.readFileSync(file, "utf8");
  const bindings = nextImageBindings(source);
  if (bindings.length === 0) continue;
  for (const binding of bindings) {
    for (const tag of openingTags(source, binding)) {
      if (hasEnabledUnoptimized(tag.text)) continue;
      const rel = path.relative(root, file);
      violations.push(`${rel}:${lineOf(source, tag.start)} next/image <${binding}> is missing unoptimized`);
    }
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} next/image <Image> usage(s) omit unoptimized`);
  process.exit(1);
}
console.log("image-unoptimized: every next/image <Image> in src/ sets unoptimized");
