export type PublicTier = {
  id: string;
  name: string;
  pricePesewas: number;
  admitsCount: number;
  remaining: number;
};

export type PublicEvent = {
  id: string;
  slug: string;
  title: string;
  venue: string;
  description: string;
  startsAt: string;
  endsAt: string;
  hostName: string;
  posterUrl: string;
  isExample: boolean;
  status: "published" | "ended" | "cancelled" | "draft";
  privateLocked: boolean;
  capBlocked: boolean;
  /** D-60. On unless the organiser turned WhatsApp sales off. */
  whatsappSales: boolean;
  /** True after the owner has moved the date at least once. */
  postponed?: boolean;
  /** Sample fallback for a homepage seed. Not a real event on sale. Get tickets stays off. */
  displayOnly?: boolean;
  listPricePesewas?: number;
  listFrom?: boolean;
  tiers: PublicTier[];
};

export type SalesSummary = {
  ticketsSold: number;
  facePesewas: number;
  buyerTotalPesewas: number;
  todayFacePesewas: number;
};
