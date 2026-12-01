import type { SupabaseClient } from "@supabase/supabase-js";

import { buildRateLimitResponse, nextWindowStart } from "./helpers";

export type RateLimitInput = {
  key: string;
  action: string;
  limit: number;
  windowSeconds: number;
};

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSeconds: number; body: ReturnType<typeof buildRateLimitResponse> };

export async function checkRateLimit(
  supabase: SupabaseClient,
  input: RateLimitInput,
  nowMs: number = Date.now(),
): Promise<RateLimitResult> {
  const nowSec = Math.floor(nowMs / 1000);
  const windowStart = new Date(nextWindowStart(nowSec, input.windowSeconds) * 1000).toISOString();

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

  const nextCount = (existing?.count ?? 0) + 1;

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
    const retryAfter = input.windowSeconds - (nowSec - nextWindowStart(nowSec, input.windowSeconds));
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, retryAfter),
      body: buildRateLimitResponse(Math.max(1, retryAfter)),
    };
  }

  return { ok: true, remaining: Math.max(0, input.limit - nextCount) };
}