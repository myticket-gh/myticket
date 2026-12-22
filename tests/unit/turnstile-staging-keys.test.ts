import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  TURNSTILE_PASS_SECRET_KEY,
  TURNSTILE_PASS_SITE_KEY,
  isTurnstileDummyKey,
  parseJsonc,
  stagingWorkersBuildSiteKey,
  turnstileTestKeyProblems,
  workersCiShouldInlineStagingTurnstile,
} from "@/lib/turnstile/staging-keys";

const root = fileURLToPath(new URL("../..", import.meta.url));

function wrangler(): unknown {
  return parseJsonc(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
}

describe("staging Turnstile test keys", () => {
  it("recognises the published 1x, 2x, and 3x dummies", () => {
    expect(isTurnstileDummyKey(TURNSTILE_PASS_SITE_KEY)).toBe(true);
    expect(isTurnstileDummyKey(TURNSTILE_PASS_SECRET_KEY)).toBe(true);
    expect(isTurnstileDummyKey("2x00000000000000000000AB")).toBe(true);
    expect(isTurnstileDummyKey("3x00000000000000000000FF")).toBe(true);
    expect(isTurnstileDummyKey("3x0000000000000000000000000000000AA")).toBe(true);
    expect(isTurnstileDummyKey("0x4AAAAAAA_real_site_key")).toBe(false);
    expect(isTurnstileDummyKey("staging")).toBe(false);
  });

  it("puts staging vars on the top-level myticket-staging worker and keeps production clean", () => {
    const config = wrangler() as {
      name?: string;
      vars?: Record<string, string>;
      env?: {
        staging?: { name?: string; vars?: Record<string, string> };
        production?: { name?: string; workers_dev?: boolean; vars?: Record<string, string> };
      };
    };
    expect(config.name).toBe("myticket-staging");
    expect(config.vars?.ENVIRONMENT).toBe("staging");
    expect(config.vars?.TURNSTILE_SITE_KEY).toBe(TURNSTILE_PASS_SITE_KEY);
    expect(config.vars?.TURNSTILE_SECRET_KEY).toBe(TURNSTILE_PASS_SECRET_KEY);
    const staging = config.env?.staging;
    expect(staging?.name).toBe("myticket-staging");
    expect(staging?.vars?.ENVIRONMENT).toBe("staging");
    expect(staging?.vars?.TURNSTILE_SITE_KEY).toBe(TURNSTILE_PASS_SITE_KEY);
    expect(staging?.vars?.TURNSTILE_SECRET_KEY).toBe(TURNSTILE_PASS_SECRET_KEY);
    expect(staging?.vars?.PAYOUT_RELEASE_ENABLED).toBeUndefined();
    const production = config.env?.production;
    expect(production?.name).toBe("myticket-prod");
    expect(production?.workers_dev).toBe(false);
    expect(production?.vars?.ENVIRONMENT).toBe("production");
    expect(production?.vars?.TURNSTILE_SITE_KEY).toBeUndefined();
    expect(production?.vars?.TURNSTILE_SECRET_KEY).toBeUndefined();
    expect(turnstileTestKeyProblems(config)).toEqual([]);
  });

  it("fails when a production worker uses a test key in its own vars", () => {
    const site = TURNSTILE_PASS_SITE_KEY;
    const secret = TURNSTILE_PASS_SECRET_KEY;
    const productionTop = {
      name: "myticket",
      vars: { ENVIRONMENT: "production", TURNSTILE_SITE_KEY: site, TURNSTILE_SECRET_KEY: secret },
    };
    expect(turnstileTestKeyProblems(productionTop)).toEqual([
      "top.TURNSTILE_SITE_KEY",
      "top.TURNSTILE_SECRET_KEY",
    ]);

    const stagingTopProductionEnv = {
      name: "myticket-staging",
      vars: { ENVIRONMENT: "staging", TURNSTILE_SITE_KEY: site, TURNSTILE_SECRET_KEY: secret },
      env: {
        production: { name: "myticket", vars: { ENVIRONMENT: "production" } },
      },
    };
    expect(turnstileTestKeyProblems(stagingTopProductionEnv)).toEqual([]);

    const overridden = {
      name: "myticket-staging",
      vars: { ENVIRONMENT: "staging", TURNSTILE_SITE_KEY: site, TURNSTILE_SECRET_KEY: secret },
      env: {
        production: {
          name: "myticket",
          vars: {
            ENVIRONMENT: "production",
            TURNSTILE_SITE_KEY: "0x4AAAAAAA_real_site_key",
            TURNSTILE_SECRET_KEY: "real-secret",
          },
        },
      },
    };
    expect(turnstileTestKeyProblems(overridden)).toEqual([]);

    const failKeyOnProduction = {
      name: "myticket-production",
      vars: { ENVIRONMENT: "production", TURNSTILE_SECRET_KEY: "2x0000000000000000000000000000000AA" },
    };
    expect(turnstileTestKeyProblems(failKeyOnProduction)).toEqual(["top.TURNSTILE_SECRET_KEY"]);
  });

  it("workersCiShouldInlineStagingTurnstile respects CLOUDFLARE_ENV and WORKERS_CI_BRANCH", () => {
    const base = { workersCi: "1" as const };
    expect(workersCiShouldInlineStagingTurnstile({ ...base, cloudflareEnv: "staging", workersCiBranch: undefined })).toBe(true);
    expect(workersCiShouldInlineStagingTurnstile({ ...base, cloudflareEnv: "staging", workersCiBranch: "main" })).toBe(false);
    expect(workersCiShouldInlineStagingTurnstile({ ...base, cloudflareEnv: "production", workersCiBranch: "staging" })).toBe(
      false,
    );
    expect(workersCiShouldInlineStagingTurnstile({ ...base, cloudflareEnv: undefined, workersCiBranch: "staging" })).toBe(
      true,
    );
    expect(workersCiShouldInlineStagingTurnstile({ ...base, cloudflareEnv: undefined, workersCiBranch: "main" })).toBe(
      false,
    );
    expect(workersCiShouldInlineStagingTurnstile({ ...base, cloudflareEnv: undefined, workersCiBranch: undefined })).toBe(
      false,
    );
    expect(
      workersCiShouldInlineStagingTurnstile({ workersCi: undefined, cloudflareEnv: "staging", workersCiBranch: "staging" }),
    ).toBe(false);
  });

  it("inlines the pass site key only for qualifying Workers Builds staging runs", () => {
    const config = wrangler();
    const inline = (overrides: Partial<Parameters<typeof stagingWorkersBuildSiteKey>[0]>) =>
      stagingWorkersBuildSiteKey({
        workersCi: "1",
        cloudflareEnv: undefined,
        workersCiBranch: undefined,
        config,
        alreadySet: undefined,
        ...overrides,
      });

    expect(inline({ cloudflareEnv: "staging" })).toBe(TURNSTILE_PASS_SITE_KEY);
    expect(inline({ workersCiBranch: "staging" })).toBe(TURNSTILE_PASS_SITE_KEY);
    expect(inline({ cloudflareEnv: "production" })).toBeUndefined();
    expect(inline({ workersCiBranch: "main" })).toBeUndefined();
    expect(inline({ cloudflareEnv: undefined, workersCiBranch: undefined })).toBeUndefined();
    expect(inline({ workersCi: undefined, cloudflareEnv: "staging" })).toBeUndefined();
    expect(inline({ cloudflareEnv: "staging", alreadySet: "0x4AAAAAAA_real" })).toBeUndefined();
    const production = {
      name: "myticket",
      vars: { ENVIRONMENT: "production", TURNSTILE_SITE_KEY: TURNSTILE_PASS_SITE_KEY },
    };
    expect(inline({ cloudflareEnv: "staging", config: production })).toBeUndefined();
  });

  it("keeps the test keys out of workflow env and the example env files", () => {
    const workflowDir = join(root, ".github/workflows");
    const files = [
      ...readdirSync(workflowDir).map((name) => join(workflowDir, name)),
      join(root, ".env.example"),
      join(root, ".dev.vars.example"),
    ];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      const hit = [TURNSTILE_PASS_SITE_KEY, TURNSTILE_PASS_SECRET_KEY, "2x00000000000000000000", "3x00000000000000000000"].find(
        (needle) => text.includes(needle),
      );
      expect({ file, hit: hit ?? null }).toEqual({ file, hit: null });
    }
  });
});