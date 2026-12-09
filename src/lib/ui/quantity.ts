export const QUANTITY_MIN = 1;
export const QUANTITY_MAX = 10;

/** How many units fit in one order: at most 10 people, the stock left, and 10 units. */
export function ticketQuantityCap(remaining: number, admitsCount: number): number {
  const admits = Number.isFinite(admitsCount) && admitsCount >= 1 ? Math.floor(admitsCount) : 1;
  const left = Number.isFinite(remaining) ? Math.max(0, Math.floor(remaining)) : 0;
  const byPeople = Math.floor(QUANTITY_MAX / admits);
  return Math.min(QUANTITY_MAX, left, byPeople);
}

export function stepQuantity(
  value: number,
  delta: number,
  bounds?: { min?: number; max?: number },
): number {
  const min = bounds?.min ?? QUANTITY_MIN;
  const max = bounds?.max ?? QUANTITY_MAX;
  const current = Number.isFinite(value) ? Math.trunc(value) : min;
  const next = current + Math.trunc(delta);
  if (next < min) return min;
  if (next > max) return max;
  return next;
}
