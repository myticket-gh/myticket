/**
 * Cloudflare's published Turnstile dummy keys.
 * https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 * The 1x pair always passes. 2x always fails. 3x is interactive or "token already spent".
 * These are not credentials. A real Turnstile site key starts with 0x.
 */
export const TURNSTILE_PASS_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_PASS_SECRET_KEY = "1x0000000000000000000000000000000AA";

export function isTurnstileDummyKey(value: string): boolean {
  return /^[123]x0+[0-9A-F]{2}$/.test(value);
}

export function parseJsonc(text: string): unknown {
  const withoutBlock = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const withoutLine = withoutBlock.replace(/^\s*\/\/.*$/gm, "");
  return JSON.parse(withoutLine) as unknown;
}

type EnvBlock = {
  label: string;
  name: string;
  environment: string | undefined;
  turnstile: Record<string, string>;
};

function turnstileVars(vars: unknown): Record<string, string> {
  if (!vars || typeof vars !== "object") return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (!key.includes("TURNSTILE") || typeof value !== "string") continue;
    out[key] = value;
  }
  return out;
}

function environmentName(vars: unknown): string | undefined {
  if (!vars || typeof vars !== "object") return undefined;
  const value = (vars as { ENVIRONMENT?: unknown }).ENVIRONMENT;
  return typeof value === "string" ? value : undefined;
}

function readBlock(label: string, name: unknown, vars: unknown): EnvBlock {
  return {
    label,
    name: typeof name === "string" && name.length > 0 ? name : label,
    environment: environmentName(vars),
    turnstile: turnstileVars(vars),
  };
}

function isStagingWorker(block: EnvBlock): boolean {
  return block.environment === "staging" && block.name.includes("staging");
}

type WranglerShape = {
  name?: unknown;
  vars?: unknown;
  env?: unknown;
};

function blocksFrom(config: unknown): { top: EnvBlock; sections: EnvBlock[] } {
  const root = config && typeof config === "object" ? (config as WranglerShape) : {};
  const top = readBlock("top", root.name, root.vars);
  const sections: EnvBlock[] = [];
  if (root.env && typeof root.env === "object") {
    for (const [label, value] of Object.entries(root.env)) {
      if (!value || typeof value !== "object") continue;
      const section = value as { name?: unknown; vars?: unknown };
      const inheritedName = typeof section.name === "string" ? section.name : root.name;
      sections.push(readBlock(label, inheritedName, section.vars));
    }
  }
  return { top, sections };
}

/** Names of Turnstile settings that would ship a 1x/2x/3x key outside the staging worker. */
export function turnstileTestKeyProblems(config: unknown): string[] {
  const { top, sections } = blocksFrom(config);
  const problems: string[] = [];
  const blocks = [top, ...sections];
  for (const block of blocks) {
    if (isStagingWorker(block)) continue;
    for (const [key, value] of Object.entries(block.turnstile)) {
      if (isTurnstileDummyKey(value)) problems.push(`${block.label}.${key}`);
    }
  }
  if (!isStagingWorker(top)) return problems;
  for (const section of sections) {
    if (isStagingWorker(section)) continue;
    for (const [key, value] of Object.entries(top.turnstile)) {
      if (!isTurnstileDummyKey(value)) continue;
      const override = section.turnstile[key];
      if (override === undefined || isTurnstileDummyKey(override)) {
        problems.push(`${section.label} inherits ${key}`);
      }
    }
  }
  return problems;
}

/**
 * Site key to inline as NEXT_PUBLIC_TURNSTILE_SITE_KEY.
 * Workers Builds sets WORKERS_CI=1. Wrangler vars are not in that build environment.
 * GitHub Actions and local builds leave this unset so they keep the local bot-check stub.
 */
function stagingTurnstileBlock(config: unknown): EnvBlock | undefined {
  const { top, sections } = blocksFrom(config);
  if (isStagingWorker(top)) return top;
  return sections.find(isStagingWorker);
}

function workersBuildTargetsStaging(target: string | undefined): boolean {
  return target?.trim().toLowerCase() === "staging";
}

export function stagingWorkersBuildSiteKey(input: {
  workersCi: string | undefined;
  /** Workers Builds sets CLOUDFLARE_ENV to the wrangler `--env` name (e.g. staging | production). */
  workersBuildTarget: string | undefined;
  config: unknown;
  alreadySet: string | undefined;
}): string | undefined {
  if (input.workersCi !== "1") return undefined;
  if (!workersBuildTargetsStaging(input.workersBuildTarget)) return undefined;
  if (input.alreadySet) return undefined;
  const staging = stagingTurnstileBlock(input.config);
  if (!staging) return undefined;
  const site = staging.turnstile.TURNSTILE_SITE_KEY;
  if (site !== TURNSTILE_PASS_SITE_KEY) return undefined;
  return site;
}
