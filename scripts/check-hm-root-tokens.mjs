import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const D1_SURFACE_TOKENS = [
  "--bg-page",
  "--bg-card",
  "--bg-soft",
  "--bg-raised",
  "--bg-inset",
  "--bg-menu",
  "--divider",
  "--text",
  "--text-2",
  "--text-muted",
  "--text-placeholder",
  "--text-inverse",
  "--line",
  "--line-strong",
  "--action",
  "--action-fg",
  "--action-hover",
  "--action-active",
  "--brand",
  "--brand-ink",
  "--focus",
  "--scrim",
  "--hero-wash",
  "--font-sans",
  "--gutter",
  "--content",
  "--content-wide",
];

const D1_VAR_REFS = D1_SURFACE_TOKENS.map((token) => `var(${token})`);

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const root = path.resolve(argValue("--root") ?? repoRoot);

function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesIn(full));
    else if (entry.name.endsWith(".css")) found.push(full);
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

function stripNotPseudos(selector) {
  let result = "";
  for (let i = 0; i < selector.length; i += 1) {
    if (selector.startsWith(":not(", i)) {
      i += 4;
      let depth = 1;
      while (i < selector.length && depth > 0) {
        i += 1;
        if (selector[i] === "(") depth += 1;
        else if (selector[i] === ")") depth -= 1;
      }
      continue;
    }
    result += selector[i];
  }
  return result;
}

function isHomepageScoped(selector) {
  return /\.hm-home(?![a-zA-Z0-9_-])/.test(stripNotPseudos(selector));
}

function targetsBareHmRoot(selector) {
  return selector.split(",").some((part) => /\.hm-root\b/.test(part) && !isHomepageScoped(part));
}

function declaredProps(body) {
  return [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+)/gi)].map((match) => ({
    name: match[1],
    value: match[2].trim(),
  }));
}

const violations = [];
for (const file of filesIn(path.join(root, "src"))) {
  const rel = path.relative(root, file).replaceAll("\\", "/");
  if (rel === "src/styles/tokens.css") continue;
  const css = stripComments(fs.readFileSync(file, "utf8"));
  walkCssRules(css, (selector, body) => {
    if (!targetsBareHmRoot(selector)) return;
    for (const prop of declaredProps(body)) {
      const leaksSurface = D1_SURFACE_TOKENS.includes(prop.name);
      const remapsHomeAlias = prop.name.startsWith("--hm-") && D1_VAR_REFS.some((ref) => prop.value.includes(ref));
      if (!leaksSurface && !remapsHomeAlias) continue;
      violations.push(
        `${rel}: ${selector} overrides homepage-only D1 token ${prop.name}: ${prop.value} (scope D1 surfaces to .hm-root.hm-home)`,
      );
    }
  });
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} bare .hm-root rule(s) override homepage-only D1 tokens`);
  process.exit(1);
}
console.log("hm-root-tokens: D1 homepage surface tokens stay on .hm-root.hm-home");
