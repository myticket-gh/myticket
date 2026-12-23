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

// Class-only selectors used as text inputs/fields in src/. Keep exact class
// names so wrappers such as .sc-field-label and .field-error stay unmatched.
const INPUT_CLASS_NAMES = [
  "os-inline",
  "os-field",
  "mp-field",
  "mp-area",
  "ot-field",
  "ot-qty",
  "sc-field",
  "field",
  "input",
  "xfer-input",
  "hb-field",
  "hb-area",
  "pi-field",
  "as-field",
  "ad-field",
  "ad-search",
  "si-field",
  "af-field",
  "og-price-field",
];
const INPUT_CLASS_RE = new RegExp(
  `\\.(?:${INPUT_CLASS_NAMES.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![a-zA-Z0-9_-])`,
);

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

function skipString(css, index) {
  const quote = css[index];
  let i = index + 1;
  while (i < css.length) {
    if (css[i] === "\\") {
      i += 2;
      continue;
    }
    if (css[i] === quote) return i + 1;
    i += 1;
  }
  return i;
}

function findMatchingBrace(css, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      i = skipString(css, i) - 1;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return css.length - 1;
}

function nextRuleBoundary(css, start, end) {
  for (let i = start; i < end; i += 1) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      i = skipString(css, i) - 1;
      continue;
    }
    if (ch === "{" || ch === "}" || ch === ";") return i;
  }
  return end;
}

function declarationText(body) {
  let out = "";
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '"' || ch === "'") {
      const next = skipString(body, i);
      out += body.slice(i, next);
      i = next - 1;
      continue;
    }
    if (ch === "{") {
      i = findMatchingBrace(body, i);
      continue;
    }
    out += ch;
  }
  return out;
}

function walkCssRules(css, visit) {
  function walk(from, to) {
    let i = from;
    while (i < to) {
      while (i < to && /\s/.test(css[i])) i += 1;
      if (i >= to) break;
      if (css[i] === "}") {
        i += 1;
        continue;
      }
      const preludeStart = i;
      const stop = nextRuleBoundary(css, i, to);
      if (stop >= to) break;
      if (css[stop] === ";" || css[stop] === "}") {
        i = stop + 1;
        continue;
      }
      const prelude = css.slice(preludeStart, stop).trim();
      const close = findMatchingBrace(css, stop);
      const bodyStart = stop + 1;
      const body = css.slice(bodyStart, Math.min(close, to));
      if (prelude.startsWith("@")) {
        const atName = prelude.slice(1).split(/[\s({]/)[0].toLowerCase();
        if (atName !== "keyframes" && atName !== "-webkit-keyframes" && atName !== "font-face") {
          walk(bodyStart, close);
        }
      } else if (prelude) {
        visit(prelude, declarationText(body));
        if (body.includes("{")) walk(bodyStart, close);
      }
      i = close + 1;
    }
  }
  walk(0, css.length);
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

function isPlaceholderSelector(part) {
  return /::?(?:-webkit-)?(?:input-)?placeholder\b|::-moz-placeholder\b/i.test(part);
}

function partTargetsTextControl(part) {
  if (isPlaceholderSelector(part)) return false;
  const typeMatch = part.match(/\[type\s*=\s*["']?([a-z]+)["']?\]/i);
  if (typeMatch && NON_TEXT_TYPES.has(typeMatch[1].toLowerCase())) return false;
  if (/(^|[^a-z-])(input|select|textarea)([^a-z-]|$)/i.test(part)) return true;
  return INPUT_CLASS_RE.test(part);
}

function selectorTargetsTextControl(selector) {
  return selector
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .some((part) => partTargetsTextControl(part));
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
  walkCssRules(css, (selector, body) => {
    if (!selectorTargetsTextControl(selector)) return;
    const fontSize = fontSizeFromBody(body);
    if (!fontSize) return;
    const px = toPx(fontSize, tokens);
    if (px == null) return;
    if (px + 1e-6 < MIN_PX) {
      violations.push(`${rel}: ${selector} sets font-size ${fontSize} (${px}px); text inputs must be at least 16px`);
    }
  });
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} input/select/textarea rule(s) set font-size below 16px`);
  process.exit(1);
}
console.log("input-zoom: text inputs, selects, and textareas stay at least 16px");
