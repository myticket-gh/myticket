import { NextResponse } from "next/server";

import { limitRequest, retryAfterHeader } from "@/lib/rate-limit/check";
import { readWebhookBody } from "@/lib/whatsapp/body";
import { checkTicketCode, FIND_MESSAGE, normalizeContact, requestTicketCode } from "@/lib/tickets/find";

const FIND_BODY_LIMIT = 4 * 1024;
const FIND_LIMIT = 5;
const FIND_WINDOW_SECONDS = 10 * 60;

function tooMany(retryAfterSeconds: number) {
  return NextResponse.json(
    { ok: false, message: "You're sending requests too quickly. Wait a few minutes, then try again." },
    { status: 429, headers: { "Retry-After": retryAfterHeader(retryAfterSeconds) } },
  );
}

export async function POST(request: Request) {
  const ipCeiling = await limitRequest({
    headers: request.headers,
    action: "ticket-find",
    limit: FIND_LIMIT,
    windowSeconds: FIND_WINDOW_SECONDS,
    identifiers: [],
    ipCeiling: true,
  });
  if (!ipCeiling.allowed) return tooMany(ipCeiling.retryAfterSeconds);

  const limited = await readWebhookBody(request, FIND_BODY_LIMIT);
  if (!limited.ok) return NextResponse.json({ ok: false }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    body = limited.raw ? (JSON.parse(limited.raw) as Record<string, unknown>) : {};
  } catch {
    return NextResponse.json({ ok: false, message: "Check the email or phone and try again." }, { status: 422 });
  }

  const channel = body.channel === "email" || body.channel === "whatsapp" ? body.channel : null;
  const contact = channel && typeof body.contact === "string" ? normalizeContact(body.contact, channel) : null;
  if (contact) {
    const rate = await limitRequest({
      headers: request.headers,
      action: "ticket-find",
      limit: FIND_LIMIT,
      windowSeconds: FIND_WINDOW_SECONDS,
      identifiers: [`contact:${contact}`],
      ipCeiling: false,
    });
    if (!rate.allowed) return tooMany(rate.retryAfterSeconds);
  }

  if (!channel || !contact) {
    return NextResponse.json({ ok: false, message: "Check the email or phone and try again." }, { status: 422 });
  }

  try {
    if (typeof body.code === "string" && body.code.length > 0) {
      const checked = await checkTicketCode(contact, body.code);
      if (!checked.ok) return NextResponse.json({ ok: false, message: "That code is not valid." }, { status: 422 });
      return NextResponse.json({ ok: true, links: checked.links });
    }
    await requestTicketCode(contact, channel);
    return NextResponse.json({ ok: true, message: FIND_MESSAGE });
  } catch {
    return NextResponse.json({ ok: false, message: "Something went wrong. Try again in a moment." }, { status: 503 });
  }
}
