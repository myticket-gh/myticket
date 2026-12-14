/** Matches the checkout hold clock: whole minutes, then seconds. */
export const HOLD_WARN_MS = 120_000;

export function formatCountdown(remainingMs: number): string {
  const ms = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function holdWarns(remainingMs: number, warnBelowMs = HOLD_WARN_MS): boolean {
  return remainingMs > 0 && remainingMs <= warnBelowMs;
}
