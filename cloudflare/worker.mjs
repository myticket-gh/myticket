// Wraps the OpenNext worker so the free-plan cron can run the minute recovery.
import nextWorker from "../.open-next/worker.js";

async function runMinute(env) {
  const secret = env && typeof env.CRON_SECRET === "string" ? env.CRON_SECRET : "";
  const request = new Request("https://myticket.internal/api/internal/minute-worker", {
    method: "POST",
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });
  await nextWorker.fetch(request, env, { waitUntil() {}, passThroughOnException() {} });
}

export default {
  fetch(request, env, ctx) {
    return nextWorker.fetch(request, env, ctx);
  },
  scheduled(_event, env, ctx) {
    ctx.waitUntil(runMinute(env));
  },
};
