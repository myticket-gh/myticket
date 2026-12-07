import { isLocalPreview } from "@/lib/checkout/memory";
import { allowAction } from "@/lib/rate-limit/memory";
import { appEnvironment } from "@/lib/runtime-env";
import { createClient } from "@/lib/supabase/server";
import { turnstileOk } from "@/lib/turnstile/verify";

const HOUR_MS = 60 * 60 * 1000;
const PER_IP = 5;
const PER_EVENT = 3;

export type ReportSubmitInput = {
  eventId: string;
  type: string;
  details: string;
  contact?: string | null;
  turnstileToken: string | null;
  remoteIp?: string | null;
  environment?: string;
  secret?: string;
  nowMs?: number;
  rpc?: (fn: string, args: Record<string, unknown>) => Promise<{ ok?: boolean; error?: string }>;
};

export async function submitEventReport(input: ReportSubmitInput): Promise<{
  status: number;
  body: { ok: boolean; error?: string; message: string };
}> {
  const environment = input.environment ?? appEnvironment();
  const human = await turnstileOk({
    token: input.turnstileToken,
    secret: input.secret ?? process.env.TURNSTILE_SECRET_KEY,
    environment,
    remoteIp: input.remoteIp,
  });
  if (!human) {
    return {
      status: 422,
      body: { ok: false, error: "turnstile", message: "The bot check didn't pass. Try again." },
    };
  }
  if (!input.eventId) {
    return { status: 422, body: { ok: false, error: "not_found", message: "We couldn't find that event." } };
  }

  const now = input.nowMs ?? Date.now();
  const ip = input.remoteIp && input.remoteIp.length > 0 ? input.remoteIp : "unknown";
  const preview = input.rpc == null && isLocalPreview();
  const eventOk = preview || allowAction(`report:event:${input.eventId}:${ip}`, PER_EVENT, HOUR_MS, now);
  if (!eventOk) {
    return {
      status: 429,
      body: {
        ok: false,
        error: "rate_limit",
        message: "Too many reports from this network. Wait an hour and try again.",
      },
    };
  }
  const ipOk = preview || allowAction(`report:ip:${ip}`, PER_IP, HOUR_MS, now);
  if (!ipOk) {
    return {
      status: 429,
      body: {
        ok: false,
        error: "rate_limit",
        message: "Too many reports from this network. Wait an hour and try again.",
      },
    };
  }

  const args = {
    p_event_id: input.eventId,
    p_type: input.type,
    p_details: input.details,
    p_contact: input.contact && input.contact.trim() !== "" ? input.contact.trim() : null,
  };
  if (input.rpc) {
    const result = await input.rpc("submit_event_report", args);
    if (!result.ok) {
      return {
        status: 422,
        body: { ok: false, error: result.error ?? "failed", message: "That report didn't send. Try again." },
      };
    }
    return { status: 200, body: { ok: true, message: "Report sent. Thank you." } };
  }
  if (isLocalPreview()) {
    return { status: 200, body: { ok: true, message: "Report sent. Thank you." } };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_event_report", args);
  const result = data && typeof data === "object" ? (data as { ok?: boolean; error?: string }) : null;
  if (error || !result?.ok) {
    return {
      status: 422,
      body: { ok: false, error: result?.error ?? "failed", message: "That report didn't send. Try again." },
    };
  }
  return { status: 200, body: { ok: true, message: "Report sent. Thank you." } };
}
