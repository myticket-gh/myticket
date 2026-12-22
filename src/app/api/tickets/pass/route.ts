import { NextResponse } from "next/server";

import { limitRequest, retryAfterHeader } from "@/lib/rate-limit/check";
import {
  issuePassSession,
  passForReference,
  passForToken,
  passSessionCookieHeader,
  readPassSession,
  readPassSessionCookie,
  type PassPayload,
} from "@/lib/tickets/pass";

const PASS_BODY_LIMIT = 4 * 1024;
const NO_STORE = { "Cache-Control": "private, no-store" };

function passJson(body: unknown, status: number, extra?: HeadersInit) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...extra } });
}

export async function GET(request: Request) {
  void request;
  return passJson({ found: false }, 405, { Allow: "POST" });
}

export async function POST(request: Request) {
  const ipCeiling = await limitRequest({
    headers: request.headers,
    action: "ticket-pass",
    limit: 60,
    windowSeconds: 60,
    identifiers: [],
    ipCeiling: true,
  });
  if (!ipCeiling.allowed) {
    return passJson({ found: false, error: "rate_limit" }, 429, {
      "Retry-After": retryAfterHeader(ipCeiling.retryAfterSeconds),
    });
  }

  const limited = await readPassBody(request);
  if (!limited.ok) return passJson({ found: false }, 413);

  let body: Record<string, unknown> = {};
  if (limited.text) {
    try {
      const parsed = JSON.parse(limited.text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return passJson({ found: false }, 401);
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return passJson({ found: false }, 401);
    }
  }

  const reference = typeof body.reference === "string" ? body.reference : "";
  const token = typeof body.token === "string" ? body.token : "";
  const cookie = readPassSessionCookie(request);
  const session = cookie ? await readPassSession(cookie) : null;
  const identifiers = [
    reference ? `claim:${reference}` : null,
    token ? `claim:${token}` : null,
    session ? `session:${session.kind}:${session.id}` : null,
  ];
  if (identifiers.some(Boolean)) {
    const rate = await limitRequest({
      headers: request.headers,
      action: "ticket-pass",
      limit: 60,
      windowSeconds: 60,
      identifiers,
      ipCeiling: false,
    });
    if (!rate.allowed) {
      return passJson({ found: false, error: "rate_limit" }, 429, {
        "Retry-After": retryAfterHeader(rate.retryAfterSeconds),
      });
    }
  }

  if ((reference && token) || reference.length > 80 || token.length > 80) {
    return passJson({ found: false }, 404);
  }

  try {
    if (reference || token) {
      const pass = reference ? await passForReference(reference) : await passForToken(token);
      if (!pass) return passJson({ found: false }, 404);
      return await passOk(pass, request, reference ? { kind: "reference", id: reference } : { kind: "token", id: token });
    }

    if (!cookie) return passJson({ found: false }, 401);
    const session = await readPassSession(cookie);
    if (!session) return passJson({ found: false }, 401);
    const pass = session.kind === "reference" ? await passForReference(session.id) : await passForToken(session.id);
    if (!pass) return passJson({ found: false }, 404);
    return await passOk(pass, request, { kind: session.kind, id: session.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "ticket_order_missing" || message === "ticket_not_paid") {
      return passJson({ found: false }, 404);
    }
    console.error("ticket pass failed", err instanceof Error ? err.name : "Error");
    return passJson({ found: false }, 503);
  }
}

async function passOk(
  pass: PassPayload,
  request: Request,
  session: { kind: "reference" | "token"; id: string },
) {
  const value = await issuePassSession(session);
  const response = NextResponse.json(pass, { headers: NO_STORE });
  response.headers.append("Set-Cookie", passSessionCookieHeader(value, request));
  return response;
}

async function readPassBody(request: Request): Promise<{ ok: true; text: string } | { ok: false }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > PASS_BODY_LIMIT) return { ok: false };
  const reader = request.body?.getReader();
  if (!reader) return { ok: true, text: "" };
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > PASS_BODY_LIMIT) {
      await reader.cancel().catch(() => undefined);
      return { ok: false };
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}
