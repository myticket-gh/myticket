import { afterEach, describe, expect, it, vi } from "vitest";

const rpcCounts = new Map<string, number>();

vi.mock("@/lib/supabase/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/supabase/server")>();
  return {
    ...actual,
    createServiceClient: () => ({
      rpc: async (fn: string, args: Record<string, unknown> = {}) => {
        if (fn === "bump_rate_limit") {
          const bucket = String(args.p_bucket ?? "");
          const limit = Number(args.p_limit ?? 0);
          const next = (rpcCounts.get(bucket) ?? 0) + 1;
          rpcCounts.set(bucket, next);
          return {
            data: {
              allowed: next <= limit,
              remaining: Math.max(0, limit - next),
              retry_after_seconds: next <= limit ? 0 : 60,
              reset_at: new Date(Date.now() + 60_000).toISOString(),
            },
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    }),
  };
});

import { POST as checkoutPost } from "@/app/api/checkout/[action]/route";
import { POST as contactPost } from "@/app/api/contact/route";
import { POST as gatePost } from "@/app/api/gate/redeem/route";
import { POST as reportPost } from "@/app/api/report/route";
import { POST as findPost } from "@/app/api/tickets/find/route";
import { POST as passPost } from "@/app/api/tickets/pass/route";
import { submitContactMessage } from "@/lib/contact/submit";
import { resetRateLimits } from "@/lib/rate-limit/memory";
import { submitEventReport } from "@/lib/reports/submit";

function localPreview() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
}

function remoteRateLimit() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
}

function retryAfterSeconds(response: Response): number {
  const raw = response.headers.get("Retry-After");
  expect(raw).toMatch(/^[1-9][0-9]*$/);
  return Number(raw);
}

describe("rate-limited HTTP routes", () => {
  afterEach(() => {
    resetRateLimits();
    vi.unstubAllEnvs();
  });

  it("returns 429 and Retry-After on ticket find after the IP limit", async () => {
    localPreview();
    let last = new Response();
    for (let i = 0; i < 6; i += 1) {
      last = await findPost(
        new Request("http://local/api/tickets/find", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.8",
            "x-forwarded-for": "203.0.113.1",
          },
          body: JSON.stringify({ contact: "ama@example.test", channel: "email" }),
        }),
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);
  });

  it("does not share a ticket-find bucket across different cf-connecting-ip values", async () => {
    localPreview();
    for (let i = 0; i < 5; i += 1) {
      const response = await findPost(
        new Request("http://local/api/tickets/find", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.8",
            "x-forwarded-for": "203.0.113.1",
          },
          body: JSON.stringify({ contact: "ama@example.test", channel: "email" }),
        }),
      );
      expect(response.status).not.toBe(429);
    }
    const otherNatUser = await findPost(
      new Request("http://local/api/tickets/find", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "198.51.100.9",
          "x-forwarded-for": "203.0.113.1",
        },
        body: JSON.stringify({ contact: "kojo@example.test", channel: "email" }),
      }),
    );
    expect(otherNatUser.status).not.toBe(429);
  });

  it("keys ticket pass by claim reference before IP so shared NAT users stay independent", async () => {
    localPreview();
    for (let i = 0; i < 60; i += 1) {
      const response = await passPost(
        new Request("http://local/api/tickets/pass", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.30",
          },
          body: JSON.stringify({ reference: "mt_claim_aaa" }),
        }),
      );
      expect(response.status).not.toBe(429);
    }
    const blocked = await passPost(
      new Request("http://local/api/tickets/pass", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "198.51.100.30",
        },
        body: JSON.stringify({ reference: "mt_claim_aaa" }),
      }),
    );
    expect(blocked.status).toBe(429);
    expect(retryAfterSeconds(blocked)).toBeGreaterThanOrEqual(1);

    const otherClaim = await passPost(
      new Request("http://local/api/tickets/pass", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "198.51.100.30",
        },
        body: JSON.stringify({ reference: "mt_claim_bbb" }),
      }),
    );
    expect(otherClaim.status).not.toBe(429);
  });

  it("still 429s ticket find when one IP rotates contact identifiers", async () => {
    localPreview();
    let last = new Response();
    for (let i = 0; i < 21; i += 1) {
      last = await findPost(
        new Request("http://local/api/tickets/find", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.81",
          },
          body: JSON.stringify({ contact: `rotate-${i}@example.test`, channel: "email" }),
        }),
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);
  });

  it("lets two ticket-find contacts behind one NAT IP succeed under the IP ceiling", async () => {
    localPreview();
    for (const contact of ["nat-a@example.test", "nat-b@example.test"]) {
      for (let i = 0; i < 5; i += 1) {
        const response = await findPost(
          new Request("http://local/api/tickets/find", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "cf-connecting-ip": "198.51.100.82",
            },
            body: JSON.stringify({ contact, channel: "email" }),
          }),
        );
        expect(response.status).not.toBe(429);
      }
    }
  });

  it("still 429s ticket pass when one IP rotates claim references", async () => {
    localPreview();
    let last = new Response();
    for (let i = 0; i < 241; i += 1) {
      last = await passPost(
        new Request("http://local/api/tickets/pass", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.83",
          },
          body: JSON.stringify({ reference: `mt_rotate_${i}` }),
        }),
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);
  });

  it("does not treat rotating unverified pass cookies as distinct identifier buckets", async () => {
    localPreview();
    let last = new Response();
    for (let i = 0; i < 241; i += 1) {
      last = await passPost(
        new Request("http://local/api/tickets/pass", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.84",
            cookie: `mt_pass_session=forged-cookie-${i}`,
          },
          body: JSON.stringify({}),
        }),
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);
  });

  it("keys gate redeem by staff token before IP and returns Retry-After", async () => {
    localPreview();
    let last = new Response();
    for (let i = 0; i < 9; i += 1) {
      last = await gatePost(
        new Request("http://local/api/gate/redeem", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "cf-connecting-ip": "198.51.100.40",
          },
          body: JSON.stringify({
            token: "staff-token-aaa",
            code: "111111",
            deviceHash: "device-hash-value1",
          }),
        }),
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);

    const otherStaff = await gatePost(
      new Request("http://local/api/gate/redeem", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "cf-connecting-ip": "198.51.100.40",
        },
        body: JSON.stringify({
          token: "staff-token-bbb",
          code: "111111",
          deviceHash: "device-hash-value2",
        }),
      }),
    );
    expect(otherStaff.status).not.toBe(429);
  });

  it("keys checkout hold by normalized phone and returns Retry-After", async () => {
    localPreview();
    let last = new Response();
    for (let i = 0; i < 41; i += 1) {
      last = await checkoutPost(
        new Request("http://local/api/checkout/hold", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.50",
          },
          body: JSON.stringify({
            eventId: "e-highlife",
            tierId: "t-100",
            quantity: 1,
            phone: i % 2 === 0 ? "0241110088" : "+233241110088",
            idempotencyKey: `hold-key-same-user-${i}`,
          }),
        }),
        { params: Promise.resolve({ action: "hold" }) },
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);

    const otherBuyer = await checkoutPost(
      new Request("http://local/api/checkout/hold", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "198.51.100.50",
        },
        body: JSON.stringify({
          eventId: "e-highlife",
          tierId: "t-100",
          quantity: 1,
          phone: "0241110099",
          idempotencyKey: "hold-key-other-user-0002",
        }),
      }),
      { params: Promise.resolve({ action: "hold" }) },
    );
    expect(otherBuyer.status).not.toBe(429);
  });

  it("still 429s checkout when one IP rotates idempotency keys", async () => {
    localPreview();
    let last = new Response();
    for (let i = 0; i < 161; i += 1) {
      last = await checkoutPost(
        new Request("http://local/api/checkout/hold", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.85",
          },
          body: JSON.stringify({
            eventId: "e-highlife",
            tierId: "t-100",
            quantity: 1,
            phone: `0241110${String(100 + (i % 50)).padStart(3, "0")}`,
            idempotencyKey: `rotated-hold-key-${i}-xxxx`,
          }),
        }),
        { params: Promise.resolve({ action: "hold" }) },
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);
  });
});

describe("contact and report submit limits", () => {
  afterEach(() => {
    resetRateLimits();
    vi.unstubAllEnvs();
  });

  it("rate-limits contact submits outside local preview insert mocks via the shared checker", async () => {
    localPreview();
    const payload = {
      email: "ama.mensah@gmail.com",
      topic: "My ticket",
      message: "How can we help?",
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.77",
      environment: "local",
      secret: undefined,
      insert: async () => ({ ok: true }),
    };
    for (let i = 0; i < 5; i += 1) {
      expect((await submitContactMessage(payload)).status).toBe(200);
    }
    const blocked = await submitContactMessage(payload);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("rate_limit");
  });

  it("rate-limits report submits and keeps a second event reachable until the IP cap", async () => {
    localPreview();
    const rpc = async () => ({ ok: true });
    const base = {
      type: "didnt_happen",
      details: "The venue was closed.",
      contact: null,
      turnstileToken: "local-turnstile-ok",
      remoteIp: "203.0.113.88",
      environment: "local" as const,
      secret: undefined,
      rpc,
      nowMs: Date.UTC(2026, 11, 7, 12, 0, 0),
    };
    const eventA = "11111111-1111-4111-8111-111111111111";
    for (let i = 0; i < 3; i += 1) {
      expect((await submitEventReport({ ...base, eventId: eventA })).status).toBe(200);
    }
    expect((await submitEventReport({ ...base, eventId: eventA })).status).toBe(429);
  });
});

describe("contact and report HTTP Retry-After", () => {
  afterEach(() => {
    resetRateLimits();
    rpcCounts.clear();
    vi.unstubAllEnvs();
  });

  it("returns 429 and integer Retry-After from the contact route", async () => {
    remoteRateLimit();
    let last = new Response();
    for (let i = 0; i < 6; i += 1) {
      last = await contactPost(
        new Request("http://local/api/contact", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.90",
          },
          body: JSON.stringify({
            email: "ama.mensah@gmail.com",
            topic: "My ticket",
            message: "How can we help?",
            turnstileToken: "local-turnstile-ok",
          }),
        }),
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);
  });

  it("returns 429 and integer Retry-After from the report route", async () => {
    remoteRateLimit();
    let last = new Response();
    for (let i = 0; i < 4; i += 1) {
      last = await reportPost(
        new Request("http://local/api/report", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "198.51.100.91",
          },
          body: JSON.stringify({
            eventId: "11111111-1111-4111-8111-111111111111",
            type: "scam",
            details: "They asked for MoMo outside the app.",
            contact: "ama.mensah@gmail.com",
            turnstileToken: "local-turnstile-ok",
          }),
        }),
      );
    }
    expect(last.status).toBe(429);
    expect(retryAfterSeconds(last)).toBeGreaterThanOrEqual(1);
  });
});
