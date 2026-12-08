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
import { allowAction } from "@/lib/rate-limit/memory";

type Body = Record<string, unknown>;

async function readBody(request: Request): Promise<Body> {
  try {
    return (await request.json()) as Body;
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

function limited(action: string, ip: string | null): boolean {
  const limit = LIMITS[action];
  if (!limit) return false;
  return !allowAction(`checkout:${action}:${ip ?? "unknown"}`, limit, 10 * 60 * 1000);
}

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  const body = await readBody(request);
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for");

  try {
    if (limited(action, ip)) {
      return NextResponse.json(
        { ok: false, error: "rate_limit", message: "Too many attempts. Wait a few minutes and try again." },
        { status: 429 },
      );
    }
    if (action === "hold") {
      const result = await placeHold({
        eventId: text(body.eventId),
        tierId: text(body.tierId),
        quantity: whole(body.quantity),
        idempotencyKey: text(body.idempotencyKey),
        turnstileToken: text(body.turnstileToken) || null,
        remoteIp: ip,
      });
      return NextResponse.json(result, { status: result.ok ? 200 : result.error === "turnstile" ? 422 : 409 });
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
