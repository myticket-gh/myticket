import type { PublicTier } from "@/lib/events/types";
import { quoteOrder } from "@/lib/fees/quote";

/** All-in price for one unit of a tier. A free tier stays zero. */
export function tierBuyerPesewas(tier: Pick<PublicTier, "pricePesewas" | "admitsCount">): number {
  if (tier.pricePesewas === 0) return 0;
  return quoteOrder([
    { unitPricePesewas: tier.pricePesewas, quantity: 1, admitsCount: tier.admitsCount },
  ]).buyerTotalPesewas;
}
