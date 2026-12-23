import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIN_PX = 16;
const NON_TEXT_TYPES = new Set([
  "checkbox",
  "radio",
  "hidden",
  "range",
  "file",
  "color",
  "button",
  "submit",
  "reset",
  "image",
]);

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const root = path.resolve(argValue("--root") ?? repoRoot);

function filesIn(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesIn(full, ext));
    else if (entry.name.endsWith(ext)) found.push(full);
  }
  return found;
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function loadTokens(cssRoot) {
  const tokens = new Map();
  const tokenFile = path.join(cssRoot, "src/styles/tokens.css");
  if (!fs.existsSync(tokenFile)) return tokens;
  const css = stripComments(fs.readFileSync(tokenFile, "utf8"));
  for (const match of css.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens.set(`--${match[1]}`, match[2].trim());
  }
  return tokens;
}

function selectorTargetsTextControl(selector) {
  const parts = selector.split(",").map((part) => part.trim()).filter(Boolean);
  return parts.some((part) => {
    if (!/(^|[^a-z-])(input|select|textarea)([^a-z-]|$)/i.test(part)) return false;
    const typeMatch = part.match(/\[type\s*=\s*["']?([a-z]+)["']?\]/i);
    if (typeMatch && NON_TEXT_TYPES.has(typeMatch[1].toLowerCase())) return false;
    if (/:not\(\s*\[type\s*=\s*["']?(checkbox|radio|hidden)/i.test(part)) return true;
    return true;
  });
}

function toPx(raw, tokens, seen = new Set()) {
  const value = raw.trim().replace(/!important$/i, "").trim();
  if (!value || /^(inherit|unset|initial|revert|revert-layer)$/i.test(value)) return null;
  const varMatch = value.match(/^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i);
  if (varMatch) {
    const name = varMatch[1];
    if (seen.has(name)) return null;
    seen.add(name);
    const resolved = tokens.get(name) ?? varMatch[2];
    return resolved ? toPx(resolved, tokens, seen) : null;
  }
  const px = value.match(/^(-?[\d.]+)px$/i);
  if (px) return Number(px[1]);
  const rem = value.match(/^(-?[\d.]+)rem$/i);
  if (rem) return Number(rem[1]) * 16;
  const em = value.match(/^(-?[\d.]+)em$/i);
  if (em) return Number(em[1]) * 16;
  const bare = value.match(/^(-?[\d.]+)$/);
  if (bare) return Number(bare[1]);
  return null;
}

function fontSizeFromBody(body) {
  const direct = body.match(/(?:^|;)\s*font-size\s*:\s*([^;]+)/i);
  if (direct) return direct[1].trim();
  const shorthand = body.match(/(?:^|;)\s*font\s*:\s*([^;]+)/i);
  if (!shorthand) return null;
  const size = shorthand[1].match(/(-?[\d.]+(?:px|rem|em)|var\([^)]+\))/i);
  return size ? size[1] : null;
}

const tokens = loadTokens(root);
const violations = [];
for (const file of filesIn(path.join(root, "src"), ".css")) {
  const css = stripComments(fs.readFileSync(file, "utf8"));
  const rel = path.relative(root, file);
  for (const rule of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selector = rule[1].trim();
    if (!selectorTargetsTextControl(selector)) continue;
    const fontSize = fontSizeFromBody(rule[2]);
    if (!fontSize) continue;
    const px = toPx(fontSize, tokens);
    if (px == null) continue;
    if (px + 1e-6 < MIN_PX) {
      violations.push(`${rel}: ${selector} sets font-size ${fontSize} (${px}px); text inputs must be at least 16px`);
    }
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} input/select/textarea rule(s) set font-size below 16px`);
  process.exit(1);
}
console.log("input-zoom: text inputs, selects, and textareas stay at least 16px");
