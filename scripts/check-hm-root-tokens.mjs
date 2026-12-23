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

function isHomepageScoped(selector) {
  return /\.hm-home\b/.test(selector);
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
  for (const rule of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selector = rule[1].trim();
    if (!targetsBareHmRoot(selector)) continue;
    for (const prop of declaredProps(rule[2])) {
      const leaksSurface = D1_SURFACE_TOKENS.includes(prop.name);
      const remapsHomeAlias = prop.name.startsWith("--hm-") && D1_VAR_REFS.some((ref) => prop.value.includes(ref));
      if (!leaksSurface && !remapsHomeAlias) continue;
      violations.push(
        `${rel}: ${selector} overrides homepage-only D1 token ${prop.name}: ${prop.value} (scope D1 surfaces to .hm-root.hm-home)`,
      );
    }
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} bare .hm-root rule(s) override homepage-only D1 tokens`);
  process.exit(1);
}
console.log("hm-root-tokens: D1 homepage surface tokens stay on .hm-root.hm-home");
