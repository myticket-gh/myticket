import { afterEach, describe, expect, it, beforeEach, vi } from "vitest";

import { resetRateLimits } from "@/lib/rate-limit/memory";

type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ ok?: boolean; error?: string }>;

async function loadSubmit() {
  try {
    return await import("@/lib/reports/submit");
  } catch {
    return null;
  }
}

describe("017 report submit gate", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses a missing or failed Turnstile token and does not insert", async () => {
    const mod = await loadSubmit();
    expect(mod, "submit helper").not.toBeNull();
    const calls: unknown[] = [];
    const rpc: Rpc = async (_name, args) => {
      calls.push(args);
      return { ok: true };
    };
    const missing = await mod!.submitEventReport({
      eventId: "11111111-1111-4111-8111-111111111111",
      type: "scam",
      details: "They asked for MoMo outside the app.",
      contact: null,
      turnstileToken: null,
      remoteIp: "203.0.113.8",
      environment: "local",
      secret: undefined,
      rpc,
    });
    expect(missing.status).toBe(422);
    expect(missing.body.error).toBe("turnstile");
    expect(calls).toHaveLength(0);
    const failed = await mod!.submitEventReport({
      eventId: "11111111-1111-4111-8111-111111111111",
      type: "scam",
      details: "They asked for MoMo outside the app.",
      contact: null,
      turnstileToken: "nope",
      remoteIp: "203.0.113.8",
      environment: "local",
      secret: undefined,
      rpc,
    });
    expect(failed.status).toBe(422);
    expect(calls).toHaveLength(0);
  });

  it("returns 429 after a burst and stops inserting", async () => {
    const mod = await loadSubmit();
    expect(mod, "submit helper").not.toBeNull();
    const calls: unknown[] = [];
    const rpc: Rpc = async (_name, args) => {
      calls.push(args);
      return { ok: true };
    };
    const eventA = "11111111-1111-4111-8111-111111111111";
    const eventB = "11111111-1111-4111-8111-111111111112";
    const base = {
      type: "didnt_happen",
      details: "The venue was closed.",
      contact: null,
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.9",
      environment: "local" as const,
      secret: undefined,
      rpc,
      nowMs: Date.UTC(2026, 11, 7, 12, 0, 0),
    };
    const statuses: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const result = await mod!.submitEventReport({ ...base, eventId: eventA });
      statuses.push(result.status);
    }
    const fourth = await mod!.submitEventReport({ ...base, eventId: eventA });
    statuses.push(fourth.status);
    const other = await mod!.submitEventReport({ ...base, eventId: eventB });
    const more = await mod!.submitEventReport({ ...base, eventId: eventB });
    const overIp = await mod!.submitEventReport({ ...base, eventId: eventB });
    expect(statuses).toEqual([200, 200, 200, 429]);
    expect(other.status).toBe(200);
    expect(more.status).toBe(200);
    expect(overIp.status).toBe(429);
    expect(calls).toHaveLength(5);
    expect(fourth.body.error).toBe("rate_limit");
  });

  it("sends the report page reasons and refuses one the frame does not draw", async () => {
    const mod = await loadSubmit();
    expect(mod, "submit helper").not.toBeNull();
    const calls: Record<string, unknown>[] = [];
    const rpc: Rpc = async (_name, args) => {
      calls.push(args);
      return { ok: true };
    };
    const sent = await mod!.submitEventReport({
      eventId: "11111111-1111-4111-8111-111111111111",
      type: "unsafe",
      details: "The venue was not safe.",
      contact: "ama.mensah@gmail.com",
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.40",
      environment: "local",
      secret: undefined,
      rpc,
    });
    expect(sent.status).toBe(200);
    expect(calls[0]?.p_type).toBe("unsafe");
    const refused = await mod!.submitEventReport({
      eventId: "11111111-1111-4111-8111-111111111111",
      type: "nope",
      details: "Not a real reason.",
      contact: null,
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.41",
      environment: "local",
      secret: undefined,
      rpc,
    });
    expect(refused.status).toBe(422);
    expect(refused.body.error).toBe("bad_type");
    expect(calls).toHaveLength(1);
  });

  it("shows a distinct message when the contact is too long", async () => {
    const mod = await loadSubmit();
    expect(mod, "submit helper").not.toBeNull();
    const result = await mod!.submitEventReport({
      eventId: "11111111-1111-4111-8111-111111111111",
      type: "scam",
      details: "They asked for MoMo outside the app.",
      contact: "x".repeat(201),
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.10",
      environment: "local",
      secret: undefined,
      rpc: async () => ({ ok: false, error: "contact_too_long" }),
    });
    expect(result.status).toBe(422);
    expect(result.body.error).toBe("contact_too_long");
    expect(result.body.message.toLowerCase()).toContain("200");
    expect(result.body.message.toLowerCase()).not.toContain("details");
  });
});
