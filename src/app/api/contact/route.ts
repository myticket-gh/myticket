import { submitContactMessage } from "@/lib/contact/submit";
import { clientIpFromHeaders, retryAfterHeader } from "@/lib/rate-limit/check";
import { appEnvironment } from "@/lib/runtime-env";

export async function POST(request: Request) {
  let body: { email?: string; topic?: string; message?: string; turnstileToken?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "failed", message: "That message didn't send. Try again." }, { status: 422 });
  }
  const result = await submitContactMessage({
    email: body.email ?? "",
    topic: body.topic ?? "",
    message: body.message ?? "",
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
