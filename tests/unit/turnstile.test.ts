import { describe, expect, it } from "vitest";

import { turnstileOk } from "@/lib/turnstile/verify";

describe("turnstile", () => {
  it("fails closed outside local when the secret is missing", async () => {
    expect(await turnstileOk({ token: "local-turnstile-ok", secret: undefined, environment: "staging" })).toBe(false);
    expect(await turnstileOk({ token: "local-turnstile-ok", secret: undefined, environment: "production" })).toBe(false);
  });

  it("uses Cloudflare's public test keys: the pass secret accepts and the fail secret rejects", async () => {
    const pass = "1x0000000000000000000000000000000AA";
    const fail = "2x0000000000000000000000000000000AA";
    const token = "XXXX.DUMMY.TOKEN.XXXX";
    expect(await turnstileOk({ token, secret: pass, environment: "staging" })).toBe(true);
    expect(await turnstileOk({ token, secret: fail, environment: "staging" })).toBe(false);
  });

  it("accepts the local stub only when no secret is configured", async () => {
    expect(await turnstileOk({ token: "local-turnstile-ok", secret: undefined, environment: "local" })).toBe(true);
    expect(await turnstileOk({ token: "nope", secret: undefined, environment: "local" })).toBe(false);
  });
});
