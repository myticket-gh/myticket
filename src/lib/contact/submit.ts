import { isLocalPreview } from "@/lib/checkout/memory";
import { isContactTopic } from "@/lib/contact/topics";
import { checkRateLimit, NAT_IP_MULTIPLIER } from "@/lib/rate-limit/check";
import { appEnvironment } from "@/lib/runtime-env";
import { createServiceClient } from "@/lib/supabase/server";
import { turnstileOk } from "@/lib/turnstile/verify";

const HOUR_MS = 60 * 60 * 1000;
const PER_IP = 5;

function failure(
  error: string,
  retryAfterSeconds?: number,
): { status: number; retryAfterSeconds?: number; body: { ok: false; error: string; message: string } } {
  if (error === "rate_limit") {
    return {
      status: 429,
      retryAfterSeconds: Math.max(1, retryAfterSeconds ?? 1),
      body: { ok: false, error, message: "Too many messages. Try again in an hour." },
    };
  }
  if (error === "bad_email") {
    return { status: 422, body: { ok: false, error, message: "Enter an email we can reply to." } };
  }
  if (error === "bad_topic") {
    return { status: 422, body: { ok: false, error, message: "Choose a topic." } };
  }
  if (error === "bad_message") {
    return { status: 422, body: { ok: false, error, message: "Write a message, up to 4,000 characters." } };
  }
  return { status: 422, body: { ok: false, error, message: "That message didn't send. Try again." } };
}

export type ContactSubmitInput = {
  email: string;
  topic: string;
  message: string;
  turnstileToken: string | null;
  remoteIp?: string | null;
  environment?: string;
  secret?: string;
  nowMs?: number;
  insert?: (row: { email: string; topic: string; message: string }) => Promise<{ ok?: boolean; error?: string }>;
};

export async function submitContactMessage(input: ContactSubmitInput): Promise<{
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
    return { status: 422, body: { ok: false, error: "turnstile", message: "The bot check didn't pass. Try again." } };
  }
  const email = input.email.trim();
  const topic = input.topic.trim();
  const message = input.message.trim();
  if (email.length < 3 || email.length > 200 || !email.includes("@")) return failure("bad_email");
  if (!isContactTopic(topic)) return failure("bad_topic");
  if (message.length === 0 || message.length > 4000) return failure("bad_message");

  const now = input.nowMs ?? Date.now();
  const ip = input.remoteIp && input.remoteIp.length > 0 ? input.remoteIp : "unknown";
  const normalizedEmail = email.toLowerCase();
  const preview = input.insert == null && isLocalPreview();
  if (!preview) {
    const ipRate = await checkRateLimit(createServiceClient(), {
      key: `ip:${ip}`,
      action: "contact",
      limit: PER_IP * NAT_IP_MULTIPLIER,
      windowSeconds: HOUR_MS / 1000,
    }, now);
    if (!ipRate.allowed) return failure("rate_limit", ipRate.retryAfterSeconds);
    const emailRate = await checkRateLimit(createServiceClient(), {
      key: `email:${normalizedEmail}`,
      action: "contact",
      limit: PER_IP,
      windowSeconds: HOUR_MS / 1000,
    }, now);
    if (!emailRate.allowed) return failure("rate_limit", emailRate.retryAfterSeconds);
  }

  const row = { email, topic, message };
  if (input.insert) {
    const result = await input.insert(row);
    if (!result.ok) return failure(result.error ?? "failed");
    return { status: 200, body: { ok: true, message: "Message sent." } };
  }
  if (isLocalPreview()) return { status: 200, body: { ok: true, message: "Message sent." } };

  const supabase = createServiceClient();
  if (!supabase) return failure("failed");
  const { data, error } = await supabase.rpc("submit_contact_message", {
    p_email: email,
    p_topic: topic,
    p_message: message,
  });
  const result = data && typeof data === "object" ? (data as { ok?: boolean; error?: string }) : null;
  if (error || !result?.ok) return failure(result?.error ?? "failed");
  return { status: 200, body: { ok: true, message: "Message sent." } };
}
