/** D-146 / D-168: Paystack transfer batching limits (unverified defaults; override via env). */
export type PaystackTransferLimits = {
  maxPesowas: number;
  hourlyMaxPesowas: number;
  dailyMaxPesowas: number;
};

const UNVERIFIED_DEFAULTS: PaystackTransferLimits = {
  maxPesowas: 5_000_000,
  hourlyMaxPesowas: 25_000_000,
  dailyMaxPesowas: 50_000_000,
};

function readPesowasEnv(name: string): number | undefined {
  const raw = process.env[name]?.trim();
  if (!raw) return undefined;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export function getPaystackTransferLimits(): PaystackTransferLimits {
  return {
    maxPesowas: readPesowasEnv("PAYSTACK_TRANSFER_MAX_PESOWAS") ?? UNVERIFIED_DEFAULTS.maxPesowas,
    hourlyMaxPesowas:
      readPesowasEnv("PAYSTACK_TRANSFER_HOURLY_MAX_PESOWAS") ??
      UNVERIFIED_DEFAULTS.hourlyMaxPesowas,
    dailyMaxPesowas:
      readPesowasEnv("PAYSTACK_TRANSFER_DAILY_MAX_PESOWAS") ?? UNVERIFIED_DEFAULTS.dailyMaxPesowas,
  };
}

/** Slice 0+: automatic payout release must stay off until legal review (D-144). */
export function isPayoutReleaseEnabled(): boolean {
  const flag = process.env.PAYOUT_RELEASE_ENABLED?.trim().toLowerCase();
  return flag === "true" || flag === "1";
}