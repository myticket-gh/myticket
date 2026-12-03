import { NextResponse } from "next/server";

import { allowAction } from "@/lib/rate-limit/memory";
import { passForReference, passForToken } from "@/lib/tickets/pass";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") ?? "";
  const token = url.searchParams.get("token") ?? "";
  if ((reference && token) || (!reference && !token)) {
    return NextResponse.json({ found: false }, { status: 404 });
  }
  if (reference.length > 80 || token.length > 80) {
    return NextResponse.json({ found: false }, { status: 404 });
  }
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "unknown";
  if (!allowAction(`ticket-pass:${ip}`, 60, 60_000)) {
    return NextResponse.json({ found: false, error: "rate_limit" }, { status: 429 });
  }
  try {
    const pass = reference ? await passForReference(reference) : await passForToken(token);
    if (!pass) return NextResponse.json({ found: false }, { status: 404 });
    return NextResponse.json(pass, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "ticket_order_missing" || message === "ticket_not_paid") {
      return NextResponse.json({ found: false }, { status: 404 });
    }
    console.error("ticket pass failed", err instanceof Error ? err.name : "Error");
    return NextResponse.json({ found: false }, { status: 503 });
  }
}
