export function nextWindowStart(nowSeconds: number, windowSeconds: number): number {
  return Math.floor(nowSeconds / windowSeconds) * windowSeconds;
}

export function buildRateLimitResponse(retryAfterSeconds: number): {
  message: string;
  retryAfterSeconds: number;
} {
  return {
    message: "Too many tries. Wait a moment, then try again.",
    retryAfterSeconds,
  };
}