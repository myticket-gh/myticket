import { isLocalPreview } from "@/lib/checkout/memory";
import { checkRateLimit, NAT_IP_MULTIPLIER } from "@/lib/rate-limit/check";
import { isReportType } from "@/lib/reports/reasons";
import { appEnvironment } from "@/lib/runtime-env";
import { createServiceClient } from "@/lib/supabase/server";
import { turnstileOk } from "@/lib/turnstile/verify";

const HOUR_MS = 60 * 60 * 1000;
const PER_IP = 5;
const PER_EVENT = 3;

function reportFailure(error: string | undefined, retryAfterSeconds?: number): {
  status: number;
  retryAfterSeconds?: number;
  body: { ok: false; error: string; message: string };
} {
  if (error === "rate_limit") {
    return {
      status: 429,
      retryAfterSeconds: Math.max(1, retryAfterSeconds ?? 1),
      body: { ok: false, error, message: "Too many reports for this event. Try again later." },
    };
  }
  if (error === "contact_too_long") {
    return {
      status: 422,
      body: { ok: false, error, message: "Use 200 characters or fewer for how we can reach you." },
    };
  }
  if (error === "not_found") {
    return { status: 422, body: { ok: false, error, message: "We couldn't find that event." } };
  }
  if (error === "bad_type") {
    return { status: 422, body: { ok: false, error, message: "Choose what is wrong with the event." } };
  }
  return {
    status: 422,
    body: { ok: false, error: error ?? "failed", message: "That report didn't send. Try again." },
  };
}

const EVENT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReportSubmitInput = {
  eventId: string;
  event?: string | null;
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
  retryAfterSeconds?: number;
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
  if (!isReportType(input.type)) return reportFailure("bad_type");
  const reference = (input.eventId || input.event || "").trim();
  if (!reference) return reportFailure("not_found");
  const eventId = await resolveEventId(reference, input.rpc != null);
  if (!eventId) return reportFailure("not_found");

  const now = input.nowMs ?? Date.now();
  const ip = input.remoteIp && input.remoteIp.length > 0 ? input.remoteIp : "unknown";
  const contact = input.contact && input.contact.trim() !== "" ? input.contact.trim().toLowerCase() : "";
  const preview = input.rpc == null && isLocalPreview();
  if (!preview) {
  const eventRate = await checkRateLimit(createServiceClient(), {
    key: contact ? `event:${eventId}:contact:${contact}` : `event:${eventId}:ip:${ip}`,
    action: "report-event",
    limit: PER_EVENT,
    windowSeconds: HOUR_MS / 1000,
  }, now);
  if (!eventRate.allowed) {
    return {
      status: 429,
      retryAfterSeconds: eventRate.retryAfterSeconds,
      body: {
        ok: false,
        error: "rate_limit",
        message: "Too many reports from this network. Wait an hour and try again.",
      },
    };
  }
  if (contact) {
    const contactRate = await checkRateLimit(createServiceClient(), {
      key: `contact:${contact}`,
      action: "report-contact",
      limit: PER_IP,
      windowSeconds: HOUR_MS / 1000,
    }, now);
    if (!contactRate.allowed) {
      return {
        status: 429,
        retryAfterSeconds: contactRate.retryAfterSeconds,
        body: {
          ok: false,
          error: "rate_limit",
          message: "Too many reports from this network. Wait an hour and try again.",
        },
      };
    }
  }
  const ipRate = await checkRateLimit(createServiceClient(), {
    key: `ip:${ip}`,
    action: "report-ip",
    limit: contact ? PER_IP * NAT_IP_MULTIPLIER : PER_IP,
    windowSeconds: HOUR_MS / 1000,
  }, now);
  if (!ipRate.allowed) {
    return {
      status: 429,
      retryAfterSeconds: ipRate.retryAfterSeconds,
      body: {
        ok: false,
        error: "rate_limit",
        message: "Too many reports from this network. Wait an hour and try again.",
      },
    };
  }
  }

  const args = {
    p_event_id: eventId,
    p_type: input.type,
    p_details: input.details,
    p_contact: input.contact && input.contact.trim() !== "" ? input.contact.trim() : "",
  };
  if (input.rpc) {
    const result = await input.rpc("submit_event_report", args);
    if (!result.ok) return reportFailure(result.error);
    return { status: 200, body: { ok: true, message: "Report sent. Thank you." } };
  }
  if (isLocalPreview()) {
    return { status: 200, body: { ok: true, message: "Report sent. Thank you." } };
  }

  const supabase = createServiceClient();
  if (!supabase) return reportFailure("failed");
  const { data, error } = await supabase.rpc("submit_event_report", args);
  const result = data && typeof data === "object" ? (data as { ok?: boolean; error?: string }) : null;
  if (error || !result?.ok) return reportFailure(result?.error);
  return { status: 200, body: { ok: true, message: "Report sent. Thank you." } };
}

async function resolveEventId(reference: string, fromTest: boolean): Promise<string | null> {
  if (EVENT_UUID.test(reference)) return reference;
  const fromPath = reference.match(/\/e\/([a-z0-9-]+)/i);
  const slug = fromPath?.[1] ?? (/^[a-z0-9-]+$/i.test(reference) ? reference : "");
  if (!slug || fromTest) return null;
  if (isLocalPreview()) return reference;
  const supabase = createServiceClient();
  if (!supabase) return null;
  const { data } = await supabase.from("events").select("id").eq("slug", slug).maybeSingle();
  const id = data && typeof data === "object" && "id" in data ? String((data as { id: string }).id) : "";
  return EVENT_UUID.test(id) ? id : null;
}
