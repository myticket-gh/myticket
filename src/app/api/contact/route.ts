import { submitContactMessage } from "@/lib/contact/submit";
import { appEnvironment } from "@/lib/runtime-env";

export async function POST(request: Request) {
  let body: { email?: string; topic?: string; message?: string; turnstileToken?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "failed", message: "That message didn't send. Try again." }, { status: 422 });
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const result = await submitContactMessage({
    email: body.email ?? "",
    topic: body.topic ?? "",
    message: body.message ?? "",
    turnstileToken: body.turnstileToken ?? null,
    remoteIp: request.headers.get("cf-connecting-ip") ?? forwarded,
    environment: appEnvironment(),
    secret: process.env.TURNSTILE_SECRET_KEY,
  });
  return Response.json(result.body, { status: result.status });
}
