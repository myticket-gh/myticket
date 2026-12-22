import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

function runMinuteScript(status: number): string {
  return `
    import { runMinute } from ${JSON.stringify(new URL("../../cloudflare/worker.mjs", import.meta.url).href)};
    const fetchImpl = async () => new Response(${JSON.stringify(status === 200 ? "ok" : "nope")}, { status: ${status} });
    await runMinute({ CRON_SECRET: "cron-test" }, { fetch: fetchImpl });
  `;
}

describe("cloudflare runMinute", () => {
  it("throws when the minute-worker endpoint returns a non-2xx status", () => {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", runMinuteScript(503)], {
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}\n${result.stdout}`).toMatch(/minute-worker/i);
  });

  it("resolves when the minute-worker endpoint returns 2xx", () => {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", runMinuteScript(200)], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
  });
});
