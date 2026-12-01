import { quoteOrder, type FeeQuote } from "@/lib/fees/quote";

/** Face price of a free-ticket pack. GH¢0.50 per ticket, before fees. */
export const PACK_FACE_PESEWAS: Record<number, number> = {
  50: 2500,
  100: 5000,
  150: 7500,
  250: 12500,
};

export function quotePack(size: number): FeeQuote | null {
  const face = PACK_FACE_PESEWAS[size];
  if (!face) return null;
  return quoteOrder([{ unitPricePesewas: face, quantity: 1, admitsCount: 1 }]);
}
