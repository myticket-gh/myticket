export const QUANTITY_MIN = 1;
export const QUANTITY_MAX = 10;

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
