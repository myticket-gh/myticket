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
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const result = await submitEventReport({
    eventId: body.eventId ?? "",
    event: body.event ?? "",
    type: body.type ?? "",
    details: body.details ?? "",
    contact: body.contact ?? null,
    turnstileToken: body.turnstileToken ?? null,
    remoteIp: request.headers.get("cf-connecting-ip") ?? forwarded,
    environment: appEnvironment(),
    secret: process.env.TURNSTILE_SECRET_KEY,
  });
  return Response.json(result.body, { status: result.status });
}
