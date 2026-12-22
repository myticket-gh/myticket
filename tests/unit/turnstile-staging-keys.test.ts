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

  it("puts only the always-pass keys on the staging worker", () => {
    const config = wrangler() as {
      name?: string;
      vars?: Record<string, string>;
      env?: {
        staging?: { name?: string; vars?: Record<string, string> };
        production?: { name?: string; workers_dev?: boolean; vars?: Record<string, string> };
      };
    };
    expect(config.name).toBe("myticket-staging");
    expect(config.vars?.TURNSTILE_SITE_KEY).toBeUndefined();
    const staging = config.env?.staging;
    expect(staging?.name).toBe("myticket-staging");
    expect(staging?.vars?.ENVIRONMENT).toBe("staging");
    expect(staging?.vars?.TURNSTILE_SITE_KEY).toBe(TURNSTILE_PASS_SITE_KEY);
    expect(staging?.vars?.TURNSTILE_SECRET_KEY).toBe(TURNSTILE_PASS_SECRET_KEY);
    expect(staging?.vars?.PAYOUT_RELEASE_ENABLED).toBeUndefined();
    expect(config.env?.production?.name).toBe("myticket-prod");
    expect(config.env?.production?.workers_dev).toBe(false);
    expect(config.env?.production?.vars?.ENVIRONMENT).toBe("production");
    expect(turnstileTestKeyProblems(config)).toEqual([]);
  });

  it("fails when a production worker uses or inherits a test key", () => {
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

    const inherited = {
      name: "myticket-staging",
      vars: { ENVIRONMENT: "staging", TURNSTILE_SITE_KEY: site, TURNSTILE_SECRET_KEY: secret },
      env: {
        production: { name: "myticket", vars: { ENVIRONMENT: "production" } },
      },
    };
    expect(turnstileTestKeyProblems(inherited)).toEqual([
      "production inherits TURNSTILE_SITE_KEY",
      "production inherits TURNSTILE_SECRET_KEY",
    ]);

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

  it("inlines the pass site key only for WORKERS_CI=1 with CLOUDFLARE_ENV=staging", () => {
    const config = wrangler();
    expect(
      stagingWorkersBuildSiteKey({
        workersCi: "1",
        workersBuildTarget: "staging",
        config,
        alreadySet: undefined,
      }),
    ).toBe(TURNSTILE_PASS_SITE_KEY);
    expect(
      stagingWorkersBuildSiteKey({
        workersCi: "1",
        workersBuildTarget: "production",
        config,
        alreadySet: undefined,
      }),
    ).toBeUndefined();
    expect(
      stagingWorkersBuildSiteKey({
        workersCi: "1",
        workersBuildTarget: undefined,
        config,
        alreadySet: undefined,
      }),
    ).toBeUndefined();
    expect(
      stagingWorkersBuildSiteKey({ workersCi: undefined, workersBuildTarget: "staging", config, alreadySet: undefined }),
    ).toBeUndefined();
    expect(
      stagingWorkersBuildSiteKey({
        workersCi: "1",
        workersBuildTarget: "staging",
        config,
        alreadySet: "0x4AAAAAAA_real",
      }),
    ).toBeUndefined();
    const production = {
      name: "myticket",
      vars: { ENVIRONMENT: "production", TURNSTILE_SITE_KEY: TURNSTILE_PASS_SITE_KEY },
    };
    expect(
      stagingWorkersBuildSiteKey({
        workersCi: "1",
        workersBuildTarget: "staging",
        config: production,
        alreadySet: undefined,
      }),
    ).toBeUndefined();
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
