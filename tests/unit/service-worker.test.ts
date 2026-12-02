import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("ticket service worker", () => {
  it("caches only a successful 200 response", () => {
    const source = readFileSync("public/sw.js", "utf8");
    const start = source.indexOf("event.respondWith");
    const handler = source.slice(start);
    expect(handler).toContain("response.ok");
    expect(handler).toContain("response.status === 200");
    expect(handler).not.toMatch(/cache\.put\(event\.request, copy\)\s*\n\s*return response/);
  });
});
