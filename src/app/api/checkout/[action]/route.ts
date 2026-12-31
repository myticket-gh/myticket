import { NextResponse } from "next/server";

import {
  claimFree,
  extendCheckoutHold,
  paymentStatus,
  placeHold,
  redeemCoupon,
  simulateLocalPayment,
  startPayment,
} from "@/lib/checkout/server";
import { guestPhone, validEmail } from "@/lib/checkout/guest";
import { clientIpFromHeaders, limitRequest, retryAfterHeader } from "@/lib/rate-limit/check";

type Body = Record<string, unknown>;

async function readBody(request: Request): Promise<Body> {
  try {
    const parsed: unknown = await request.json();
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Body) : {};
  } catch {
    return {};
  }
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function whole(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) ? value : Number.NaN;
}

const LIMITS: Record<string, number> = { hold: 40, pay: 30, free: 20 };

function checkoutIdentifiers(action: string, body: Body): string[] {
  const identifiers: string[] = [];
  const phone = guestPhone(text(body.phone));
  const email = text(body.email).trim().toLowerCase();
  const orderId = text(body.orderId);
  const holdId = text(body.holdId);
  const reference = text(body.reference);
  if (phone) identifiers.push(`phone:${phone}`);
  if (email && validEmail(email)) identifiers.push(`email:${email}`);
  if (orderId) identifiers.push(`order:${orderId}`);
  if (holdId) identifiers.push(`hold:${holdId}`);
  if (reference) identifiers.push(`ref:${reference}`);
  if (action === "coupon" && orderId) identifiers.unshift(`order:${orderId}`);
  return identifiers;
}

async function limited(request: Request, action: string, body: Body) {
  const limit = LIMITS[action];
  if (!limit) return null;
  const result = await limitRequest({
    headers: request.headers,
    action: `checkout:${action}`,
    limit,
    windowSeconds: 10 * 60,
    identifiers: checkoutIdentifiers(action, body),
  });
  if (result.allowed) return null;
  return NextResponse.json(
    { ok: false, error: "rate_limit", message: "Too many attempts. Wait a few minutes and try again." },
    { status: 429, headers: { "Retry-After": retryAfterHeader(result.retryAfterSeconds) } },
  );
}

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  const body = await readBody(request);
  const ip = clientIpFromHeaders(request.headers);

  try {
    const blocked = await limited(request, action, body);
    if (blocked) return blocked;
    if (action === "hold") {
      const eventId = text(body.eventId).trim();
      const tierId = text(body.tierId).trim();
      const quantity = whole(body.quantity);
      if (!eventId || !tierId || !Number.isInteger(quantity) || quantity < 1) {
        return NextResponse.json(
          {
            ok: false,
            error: "invalid_request",
            message: "Provide a valid eventId, tierId, and quantity (at least 1).",
          },
          { status: 422, headers: { "Content-Type": "application/json" } },
        );
      }
      const result = await placeHold({
        eventId,
        tierId,
        quantity,
        idempotencyKey: text(body.idempotencyKey),
        turnstileToken: text(body.turnstileToken) || null,
        remoteIp: ip,
      });
      const status = result.ok ? 200 : result.error === "turnstile" ? 422 : 409;
      const payload = result.ok
        ? result
        : {
            ...result,
            error: typeof result.error === "string" && result.error ? result.error : "hold_failed",
            message:
              typeof result.message === "string" && result.message
                ? result.message
                : "Could not hold tickets. Check your selection and try again.",
          };
      return NextResponse.json(payload, { status, headers: { "Content-Type": "application/json" } });
    }
    if (action === "coupon") {
      const result = await redeemCoupon(text(body.orderId), text(body.code));
      return NextResponse.json(result, { status: result.ok ? 200 : 422 });
    }
    if (action === "extend") {
      const result = await extendCheckoutHold(text(body.holdId));
      return NextResponse.json(result);
    }
    if (action === "pay") {
      const channel = body.channel === "card" ? "card" : "momo";
      const result = await startPayment({
        orderId: text(body.orderId),
        idempotencyKey: text(body.idempotencyKey),
        channel,
        network: text(body.network) || null,
        name: text(body.name),
        phone: text(body.phone),
        email: text(body.email),
        turnstileToken: text(body.turnstileToken) || null,
        remoteIp: ip,
        callbackOrigin: new URL(request.url).origin,
      });
      const status = result.ok ? 200 : result.error === "config_missing" ? 503 : 422;
      return NextResponse.json(result, { status });
    }
    if (action === "simulate") {
      const result = await simulateLocalPayment(text(body.reference));
      return NextResponse.json(result, { status: result.ok ? 200 : 404 });
    }
    if (action === "free") {
      const result = await claimFree({
        eventId: text(body.eventId),
        tierId: text(body.tierId),
        quantity: whole(body.quantity),
        name: text(body.name),
        phone: text(body.phone),
        phoneAgain: text(body.phoneAgain),
        idempotencyKey: text(body.idempotencyKey),
        turnstileToken: text(body.turnstileToken) || null,
        remoteIp: ip,
      });
      return NextResponse.json(result, { status: result.ok ? 200 : 422 });
    }
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  } catch {
    return NextResponse.json({ ok: false, message: "Something went wrong. Try again in a moment." }, { status: 503 });
  }
}

export async function GET(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action !== "status") return NextResponse.json({ ok: false }, { status: 404 });
  const reference = new URL(request.url).searchParams.get("reference") ?? "";
  try {
    const status = await paymentStatus(reference);
    if (!status) return NextResponse.json({ found: false }, { status: 404 });
    return NextResponse.json({ found: true, ...status });
  } catch {
    return NextResponse.json({ found: false }, { status: 503 });
  }
}
