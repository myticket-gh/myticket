import { describe, expect, it } from "vitest";

import { eventLoadStatus } from "../../scripts/event-load-status.mjs";

function htmlResponse(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

describe("event load status", () => {
  it("answers 503 for the friendly event-load screen", async () => {
    const response = htmlResponse('<html><template data-dgst="3349078891"></template></html>');
    const out = await eventLoadStatus(new Request("https://example.test/e/load-failed"), response);
    expect(out.status).toBe(503);
    expect(out.headers.get("x-robots-tag")).toBe("noindex");
    expect(out.headers.get("cache-control")).toContain("no-store");
    expect(await out.text()).toContain('data-dgst="');
  });

  it("leaves a rendered event and an unknown slug on their own statuses", async () => {
    const shown = await eventLoadStatus(
      new Request("https://example.test/e/highlife"),
      htmlResponse("<html><h1>Highlife</h1></html>"),
    );
    expect(shown.status).toBe(200);
    const missing = await eventLoadStatus(
      new Request("https://example.test/e/missing"),
      htmlResponse("missing", 404),
    );
    expect(missing.status).toBe(404);
  });

  it("does not relabel the bare Next error document", async () => {
    const response = htmlResponse('<html id="__next_error__"><template data-dgst="1"></template></html>');
    const out = await eventLoadStatus(new Request("https://example.test/e/load-failed"), response);
    expect(out.status).toBe(200);
  });
});
