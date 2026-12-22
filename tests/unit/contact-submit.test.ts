import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { submitContactMessage } from "@/lib/contact/submit";
import { resetRateLimits } from "@/lib/rate-limit/memory";

describe("contact messages", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stores a valid message and refuses a bad email or topic", async () => {
    const rows: unknown[] = [];
    const sent = await submitContactMessage({
      email: "ama.mensah@gmail.com",
      topic: "My ticket",
      message: "How can we help?",
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.50",
      environment: "local",
      secret: undefined,
      insert: async (row) => {
        rows.push(row);
        return { ok: true };
      },
    });
    expect(sent.status).toBe(200);
    expect(rows).toEqual([{ email: "ama.mensah@gmail.com", topic: "My ticket", message: "How can we help?" }]);
    const bad = await submitContactMessage({
      email: "not-an-email",
      topic: "My ticket",
      message: "Hello",
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.51",
      environment: "local",
      secret: undefined,
      insert: async () => ({ ok: true }),
    });
    expect(bad.status).toBe(422);
    expect(bad.body.error).toBe("bad_email");
  });
});
