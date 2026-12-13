export type StoredHold = {
  holdId: string;
  orderId: string;
  expiresAt: string;
  tierId: string;
  tierName: string;
  quantity?: number;
  buyerTotalPesewas: number;
  /** Ticket count chosen when the hold was created. Missing on older stored holds. */
  quantity?: number;
  quote?: Record<string, number | undefined>;
  couponCode?: string;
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

export function reserveStorageKey(eventId: string, tierId: string, quantity: number): string {
  return `myticket-key:${eventId}:${tierId}:${quantity}`;
}

export function payStorageKey(orderId: string): string {
  return `myticket-pay:${orderId}`;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function payAttemptKey(storage: StorageLike, orderId: string, createId: () => string): string {
  const slot = payStorageKey(orderId);
  const existing = storage.getItem(slot);
  if (existing && existing.length >= 16) return existing;
  const created = createId();
  storage.setItem(slot, created);
  return created;
}

/** Drops the saved hold and its reserve key so the next checkout asks for a new hold. */
export function dropHeldCheckout(
  storage: StorageLike,
  input: { slug: string; eventId: string; tierId: string; quantity: number; orderId?: string },
): void {
  storage.removeItem(HOLD_KEY(input.slug));
  storage.removeItem(reserveStorageKey(input.eventId, input.tierId, input.quantity));
  if (input.orderId) storage.removeItem(payStorageKey(input.orderId));
}
