import http from "node:http";

const port = Number(process.env.E2E_PUBLIC_EVENT_PORT ?? 54321);

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const url = req.url || "";
    if (url.startsWith("/health")) {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ok");
      return;
    }
    if (url.startsWith("/auth/v1/user")) {
      // Local E2E account fixture; every other session remains signed out.
      if ((req.headers.authorization || "").endsWith(".wave5d-account-test")) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({
          id: "00000000-0000-4000-8000-00000000005d",
          aud: "authenticated",
          role: "authenticated",
          email: "wave5d@example.com",
          app_metadata: {},
          user_metadata: {},
          identities: [],
          created_at: "2026-01-01T00:00:00Z",
        }));
        return;
      }
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ message: "no session" }));
      return;
    }
    if (url.includes("/rpc/public_event")) {
      let slug = "";
      try {
        slug = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}").p_slug ?? "";
      } catch {
        slug = "";
      }
      if (slug === "load-failed") {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ code: "42501", message: "permission denied for schema private" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ found: false }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: "not mocked" }));
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`e2e public_event mock on 127.0.0.1:${port}`);
});
