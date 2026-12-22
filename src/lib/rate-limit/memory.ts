const buckets = new Map<string, number[]>();
const windows = new Map<string, { startMs: number; count: number }>();

/** Per-isolate limit. The free plan has no shared store. */
export function allowAction(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (buckets.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  return true;
}

export function consumeMemoryLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  now = Date.now(),
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const windowMs = Math.max(1, windowSeconds) * 1000;
  const startMs = Math.floor(now / windowMs) * windowMs;
  const resetAtMs = startMs + windowMs;
  const current = windows.get(key);
  const count = !current || current.startMs !== startMs ? 1 : current.count + 1;
  windows.set(key, { startMs, count });
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
  if (count > limit) {
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  return { allowed: true, remaining: Math.max(0, limit - count), retryAfterSeconds: 0 };
}

export function resetRateLimits(): void {
  buckets.clear();
  windows.clear();
}
