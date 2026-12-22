import { clientIpFromHeaders, retryAfterHeader } from "@/lib/rate-limit/check";
import { appEnvironment } from "@/lib/runtime-env";
import { submitEventReport } from "@/lib/reports/submit";

export async function POST(request: Request) {
  let body: {
    eventId?: string;
    event?: string;
    type?: string;
    details?: string;
    contact?: string;
    turnstileToken?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "failed", message: "That report didn't send. Try again." }, { status: 422 });
  }
  const result = await submitEventReport({
    eventId: body.eventId ?? "",
    event: body.event ?? "",
    type: body.type ?? "",
    details: body.details ?? "",
    contact: body.contact ?? null,
    turnstileToken: body.turnstileToken ?? null,
    remoteIp: clientIpFromHeaders(request.headers),
    environment: appEnvironment(),
    secret: process.env.TURNSTILE_SECRET_KEY,
  });
  const headers =
    result.status === 429
      ? { "Retry-After": retryAfterHeader(result.retryAfterSeconds ?? 1) }
      : undefined;
  return Response.json(result.body, { status: result.status, headers });
}
