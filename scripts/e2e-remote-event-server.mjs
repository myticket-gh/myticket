import { spawn } from "node:child_process";
import http from "node:http";

import { eventLoadStatus } from "./event-load-status.mjs";

const port = Number(process.env.E2E_EVENT_PORT ?? 3101);
const upstreamPort = Number(process.env.E2E_EVENT_UPSTREAM_PORT ?? 3102);
const upstream = `http://127.0.0.1:${upstreamPort}`;

const child = spawn("npx", ["next", "start", "-p", String(upstreamPort)], {
  stdio: "inherit",
  env: process.env,
});

function stop(code) {
  child.kill("SIGTERM");
  process.exit(code);
}

process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));
child.on("exit", (code) => process.exit(code ?? 0));

async function waitForUpstream() {
  const deadline = Date.now() + 110_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${upstream}/api/health`);
      if (response.ok) return;
    } catch {
      /* next start is still booting */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("event page server did not become healthy");
}

function forward(req, res) {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", async () => {
    try {
      const url = new URL(req.url || "/", upstream);
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined || key === "host" || key === "connection") continue;
        headers.set(key, Array.isArray(value) ? value.join(", ") : value);
      }
      const method = req.method || "GET";
      const body = method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks);
      const upstreamResponse = await fetch(url, { method, headers, body });
      const out = await eventLoadStatus(new Request(url, { method }), upstreamResponse);
      res.statusCode = out.status;
      out.headers.forEach((value, key) => {
        if (key === "content-length" || key === "content-encoding" || key === "transfer-encoding") return;
        res.setHeader(key, value);
      });
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (error) {
      res.statusCode = 502;
      res.end(error instanceof Error ? error.message : "proxy failed");
    }
  });
}

await waitForUpstream();
http.createServer(forward).listen(port, "127.0.0.1", () => {
  console.log(`event page proxy on 127.0.0.1:${port} -> ${upstream}`);
});
