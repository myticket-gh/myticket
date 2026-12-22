import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/tickets/pass/route";
import { memoryStore } from "@/lib/checkout/memory";
import { resetRateLimits } from "@/lib/rate-limit/memory";
import { base64UrlToBytes, timeWindow } from "@/lib/tickets/codec";
import { resetIssuedTickets } from "@/lib/tickets/issue";
import { openTicketCode, signWindow } from "@/lib/tickets/keys";
import {
  PASS_SESSION_COOKIE,
  issuePassSession,
  readPassSession,
} from "@/lib/tickets/pass";

function localEnv() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `test:${Buffer.alloc(32, 5).toString("base64url")}`);
}

async function pendingReference(key: string) {
  localEnv();
  const held = await memoryStore().createHold("e-highlife", "t-100", 1, key);
  expect(held.ok).toBe(true);
  if (!held.ok || typeof held.orderId !== "string") throw new Error("hold");
  const pay = memoryStore().createPayment({
    orderId: held.orderId,
    idempotencyKey: `${key}-pay`,
    channel: "momo",
    network: "mtn",
    name: "Ama Mensah",
    phone: "+233241110088",
    email: "ama@example.test",
  });
  expect(pay.ok).toBe(true);
  if (!pay.ok || !pay.reference) throw new Error("pay");
  return pay.reference;
}

async function paidReference(key: string) {
  const reference = await pendingReference(key);
  const payment = memoryStore().payments.find((item) => item.reference === reference);
  if (!payment) throw new Error("payment");
  memoryStore().markPaid(reference, payment.amountPesewas, "GHS");
  return reference;
}

function postPass(body: unknown, cookie?: string, url = "http://localhost/api/tickets/pass") {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (cookie) headers.cookie = cookie;
  return POST(
    new Request(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

function cookieHeader(response: Response): string {
  const raw = response.headers.get("set-cookie") ?? "";
  const pair = raw.split(";")[0] ?? "";
  return pair;
}

describe("ticket pass route", () => {
  afterEach(() => {
    resetIssuedTickets();
    resetRateLimits();
    memoryStore().orders.length = 0;
    memoryStore().holds.length = 0;
    memoryStore().payments.length = 0;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejects GET with 405, Allow POST, and no-store", async () => {
    localEnv();
    const response = await GET(new Request("http://localhost/api/tickets/pass?reference=mt_abcdefgh&token=abcdEFGHijklMNOP"));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(response.headers.get("Cache-Control")).toMatch(/no-store/);
    const text = await response.text();
    expect(text).not.toContain("privateKey");
    expect(text).not.toContain("mt_abcdefgh");
  });

  it("requires a signed pass-session cookie or a short-lived claim handoff", async () => {
    localEnv();
    const missing = await postPass({});
    expect(missing.status).toBe(401);
    expect(await missing.json()).toEqual({ found: false });
    expect(missing.headers.get("Cache-Control")).toMatch(/no-store/);
  });

  it("returns a pass for a claim handoff and sets an HttpOnly SameSite=Lax cookie", async () => {
    const reference = await paidReference("pass-claim-key-0001");
    const response = await postPass({ reference });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toMatch(/no-store/);
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${PASS_SESSION_COOKIE}=`);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).not.toMatch(/Secure/i);
    const body = (await response.json()) as {
      found?: boolean;
      reference?: string;
      tickets?: Array<{ privateKey: string; publicKey: string; token: string; revocation: number }>;
    };
    expect(body.reference).toBe(reference);
    expect(body.tickets?.[0]?.privateKey).toBeTruthy();
    const ticket = body.tickets![0]!;
    const nowMs = Date.now();
    const qr = signWindow(
      base64UrlToBytes(ticket.privateKey),
      base64UrlToBytes(ticket.token),
      timeWindow(nowMs, 0),
      ticket.revocation,
    );
    const opened = await openTicketCode(qr, {
      publicKey: base64UrlToBytes(ticket.publicKey),
      revocation: ticket.revocation,
      fixed: false,
      nowMs,
      offsetMs: 0,
    });
    expect(opened.ok).toBe(true);
  });

  it("sets Secure on the pass-session cookie for https", async () => {
    const reference = await paidReference("pass-secure-key-0001");
    const response = await postPass({ reference }, undefined, "https://myticket.gh/api/tickets/pass");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie") ?? "").toMatch(/Secure/i);
  });

  it("returns a pass for a valid signed pass-session cookie", async () => {
    const reference = await paidReference("pass-cookie-key-0001");
    const claimed = await postPass({ reference });
    expect(claimed.status).toBe(200);
    const cookie = cookieHeader(claimed);
    const again = await postPass({}, cookie);
    expect(again.status).toBe(200);
    expect(again.headers.get("Cache-Control")).toMatch(/no-store/);
    const body = (await again.json()) as { reference?: string; tickets?: Array<{ privateKey: string }> };
    expect(body.reference).toBe(reference);
    expect(body.tickets?.[0]?.privateKey).toBeTruthy();
  });

  it("returns 401 for invalid, expired, and tampered cookies", async () => {
    const reference = await paidReference("pass-bad-cookie-0001");
    const invalid = await postPass({}, `${PASS_SESSION_COOKIE}=not-a-session`);
    expect(invalid.status).toBe(401);

    const expiredValue = await issuePassSession({ kind: "reference", id: reference, nowMs: Date.now() - 8 * 24 * 60 * 60 * 1000 });
    const expired = await postPass({}, `${PASS_SESSION_COOKIE}=${expiredValue}`);
    expect(expired.status).toBe(401);

    const fresh = await issuePassSession({ kind: "reference", id: reference });
    const tampered = `${fresh.slice(0, -2)}aa`;
    expect(await readPassSession(tampered)).toBeNull();
    const forged = await postPass({}, `${PASS_SESSION_COOKIE}=${tampered}`);
    expect(forged.status).toBe(401);
    expect(await forged.json()).toEqual({ found: false });
  });

  it("logs a safe error and returns 503 when issue throws", async () => {
    const reference = await paidReference("pass-throw-key-0001");
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (async () => {
      throw new DOMException("backup ABCD2345 and wrapping key", "NotSupportedError");
    }) as SubtleCrypto["deriveBits"];
    try {
      const response = await postPass({ reference });
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ found: false });
      expect(logged).toHaveBeenCalled();
      const flat = logged.mock.calls.flat().map(String).join(" ");
      expect(flat).toContain("ticket pass failed");
      expect(flat).not.toContain("ABCD2345");
      expect(flat).not.toContain("pbkdf2");
      expect(flat).not.toContain("wrapping");
      expect(flat).not.toContain(reference);
    } finally {
      crypto.subtle.deriveBits = original;
    }
  });

  it("returns 404 for a missing order and does not log", async () => {
    localEnv();
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await postPass({ reference: "mt_not_a_real_order_at_all" });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ found: false });
    expect(logged).not.toHaveBeenCalled();
  });

  it("returns 404 for an unpaid order and does not log the error", async () => {
    const reference = await pendingReference("pass-unpaid-key-0001");
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await postPass({ reference });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ found: false });
    expect(logged).not.toHaveBeenCalled();
  });

  it("returns 404 when both reference and token are present in the claim", async () => {
    localEnv();
    const both = await postPass({ reference: "mt_abcdefgh", token: "abcdefghijklmnop" });
    expect(both.status).toBe(404);
    expect(await both.json()).toEqual({ found: false });
  });
});
