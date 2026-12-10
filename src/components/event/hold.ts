export type StoredHold = {
  holdId: string;
  orderId: string;
  expiresAt: string;
  tierId: string;
  tierName: string;
  buyerTotalPesewas: number;
  /** Ticket count chosen when the hold was created. Missing on older stored holds. */
  quantity?: number;
  quote?: Record<string, number | undefined>;
};

const HOLD_KEY = (slug: string) => `myticket-hold:${slug}`;

export function readHold(slug: string): StoredHold | null {
  if (typeof sessionStorage === "undefined") return null;
  const raw = sessionStorage.getItem(HOLD_KEY(slug));
  if (!raw) return null;
  try {
    const hold = JSON.parse(raw) as StoredHold;
    const expires = new Date(hold.expiresAt).getTime();
    if (!Number.isFinite(expires) || expires <= Date.now()) return null;
    return hold;
  } catch {
    return null;
  }
}

export function writeHold(slug: string, hold: StoredHold) {
  sessionStorage.setItem(HOLD_KEY(slug), JSON.stringify(hold));
}
