import type { SupabaseClient } from "@supabase/supabase-js";

import { isLocalPreview } from "@/lib/checkout/memory";
import { createServiceClient } from "@/lib/supabase/server";

import { buildRateLimitResponse, nextWindowStart } from "./helpers";
import { consumeMemoryLimit } from "./memory";

export type RateLimitInput = {
  key: string;
  action: string;
  limit: number;
  windowSeconds: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  ok: boolean;
  body: ReturnType<typeof buildRateLimitResponse>;
};

type RateLimitClient = {
  rpc?: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
  from: SupabaseClient["from"];
};

export function clientIpFromHeaders(headers: Headers): string {
  const cf = headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

export function rateLimitBucket(input: {
  action: string;
  identifiers: Array<string | null | undefined>;
  ip: string;
}): string {
  for (const identifier of input.identifiers) {
    const value = identifier?.trim();
    if (value) return `${input.action}:${value}`;
  }
  return `${input.action}:ip:${input.ip || "unknown"}`;
}

export function retryAfterSecondsFromReset(resetAt: string | number | Date, nowMs: number = Date.now()): number {
  const resetMs = resetAt instanceof Date ? resetAt.getTime() : typeof resetAt === "number" ? resetAt : Date.parse(resetAt);
  if (!Number.isFinite(resetMs)) return 1;
  return Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
}

export function retryAfterHeader(seconds: number): string {
  return String(Math.max(1, Math.floor(seconds) || 1));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      return asRecord(JSON.parse(value));
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function resultFromParts(
  allowed: boolean,
  remaining: number,
  retryAfterSeconds: number,
): RateLimitResult {
  const retry = allowed ? 0 : Math.max(1, retryAfterSeconds);
  return {
    allowed,
    remaining,
    retryAfterSeconds: retry,
    ok: allowed,
    body: buildRateLimitResponse(Math.max(1, retry || 1)),
  };
}

function memoryResult(input: RateLimitInput, nowMs: number): RateLimitResult {
  const consumed = consumeMemoryLimit(`${input.action}:${input.key}`, input.limit, input.windowSeconds, nowMs);
  return resultFromParts(consumed.allowed, consumed.remaining, consumed.retryAfterSeconds);
}

function missingRpc(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const message = error.message ?? "";
  return code === "42883" || code === "PGRST202" || /bump_rate_limit/i.test(message);
}

async function legacyTableBump(
  supabase: RateLimitClient,
  input: RateLimitInput,
  nowMs: number,
): Promise<RateLimitResult> {
  const nowSec = Math.floor(nowMs / 1000);
  const windowStartSec = nextWindowStart(nowSec, input.windowSeconds);
  const windowStart = new Date(windowStartSec * 1000).toISOString();
  const resetAt = new Date((windowStartSec + input.windowSeconds) * 1000).toISOString();

  const { data: existing, error: selectError } = await supabase
    .from("rate_limits")
    .select("count")
    .eq("key", input.key)
    .eq("action", input.action)
    .eq("window_start", windowStart)
    .maybeSingle();

  if (selectError) {
    throw selectError;
  }

  const nextCount = ((existing as { count?: number } | null)?.count ?? 0) + 1;

  const { error: upsertError } = await supabase.from("rate_limits").upsert(
    {
      key: input.key,
      action: input.action,
      window_start: windowStart,
      count: nextCount,
    },
    { onConflict: "key,action,window_start" },
  );

  if (upsertError) {
    throw upsertError;
  }

  if (nextCount > input.limit) {
    return resultFromParts(false, 0, retryAfterSecondsFromReset(resetAt, nowMs));
  }

  return resultFromParts(true, Math.max(0, input.limit - nextCount), 0);
}

export async function checkRateLimit(
  supabase: RateLimitClient | SupabaseClient | null,
  input: RateLimitInput,
  nowMs: number = Date.now(),
): Promise<RateLimitResult> {
  const client = (supabase ?? createServiceClient()) as RateLimitClient | null;
  if (isLocalPreview() || !client) {
    return memoryResult(input, nowMs);
  }

  if (typeof client.rpc === "function") {
    const { data, error } = await client.rpc("bump_rate_limit", {
      p_bucket: `${input.action}:${input.key}`,
      p_limit: input.limit,
      p_window_seconds: input.windowSeconds,
    });
    if (!error) {
      const row = asRecord(data);
      if (!row) {
        throw new Error("bump_rate_limit returned no payload");
      }
      const allowed = row.allowed === true;
      const remaining = typeof row.remaining === "number" ? row.remaining : 0;
      const resetAt = typeof row.reset_at === "string" ? row.reset_at : null;
      const retry =
        typeof row.retry_after_seconds === "number" && row.retry_after_seconds >= 1
          ? row.retry_after_seconds
          : resetAt
            ? retryAfterSecondsFromReset(resetAt, nowMs)
            : 1;
      return resultFromParts(allowed, remaining, retry);
    }
    if (!missingRpc(error)) {
      throw error;
    }
  }

  return legacyTableBump(client, input, nowMs);
}

export async function limitRequest(input: {
  headers: Headers;
  action: string;
  limit: number;
  windowSeconds: number;
  identifiers?: Array<string | null | undefined>;
  nowMs?: number;
}): Promise<RateLimitResult> {
  const ip = clientIpFromHeaders(input.headers);
  const key = rateLimitBucket({
    action: input.action,
    identifiers: input.identifiers ?? [],
    ip,
  });
  return checkRateLimit(
    createServiceClient(),
    {
      key,
      action: input.action,
      limit: input.limit,
      windowSeconds: input.windowSeconds,
    },
    input.nowMs,
  );
}
