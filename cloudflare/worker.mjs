// Wraps the OpenNext worker so the free-plan cron can run the minute recovery.
import { eventLoadStatus } from "../scripts/event-load-status.mjs";

async function loadNextWorker() {
  const mod = await import("../.open-next/worker.js");
  return mod.default;
}

export async function runMinute(env, nextWorker) {
  const worker = nextWorker ?? (await loadNextWorker());
  const secret = env && typeof env.CRON_SECRET === "string" ? env.CRON_SECRET : "";
  const request = new Request("https://myticket.internal/api/internal/minute-worker", {
    method: "POST",
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });
  const response = await worker.fetch(request, env, { waitUntil() {}, passThroughOnException() {} });
  if (!response || !response.ok) {
    const status = response && typeof response.status === "number" ? response.status : "unknown";
    throw new Error("minute-worker failed with status " + status);
  }
}

export default {
  async fetch(request, env, ctx) {
    const nextWorker = await loadNextWorker();
    const response = await nextWorker.fetch(request, env, ctx);
    return eventLoadStatus(request, response);
  },
  scheduled(_event, env, ctx) {
    ctx.waitUntil(runMinute(env));
  },
};
