import type { PublicEvent } from "@/lib/events/types";

export type BlockReason =
  | "private"
  | "cancelled"
  | "ended"
  | "sales_ended"
  | "paused"
  | "sales_held"
  | "sold_out"
  | "display_only"
  | "waitlist_offer"
  | "waitlist_joined"
  | "open";

export type PageFlags = {
  waitlist?: "offer" | "joined";
  salesHeld?: boolean;
  salesEnded?: boolean;
};

export function blockReason(event: PublicEvent, flags: PageFlags = {}): BlockReason {
  if (event.privateLocked) return "private";
  if (event.status === "cancelled") return "cancelled";
  if (flags.salesEnded) return "sales_ended";
  const past = Boolean(event.endsAt) && new Date(event.endsAt).getTime() < Date.now();
  if (event.status === "ended" || past) return "ended";
  if (flags.salesHeld) return "sales_held";
  if (event.capBlocked) return "paused";
  if (flags.waitlist === "joined") return "waitlist_joined";
  if (event.displayOnly) return "display_only";
  if (flags.waitlist === "offer") return "waitlist_offer";
  if (event.tiers.length > 0 && event.tiers.every((tier) => tier.remaining <= 0)) return "sold_out";
  return "open";
}

export function buyEnabled(reason: BlockReason): boolean {
  switch (reason) {
    case "open":
    case "waitlist_offer":
      return true;
    case "private":
    case "cancelled":
    case "ended":
    case "sales_ended":
    case "paused":
    case "sales_held":
    case "sold_out":
    case "display_only":
    case "waitlist_joined":
      return false;
    default: {
      const unreachable: never = reason;
      return unreachable;
    }
  }
}

export function buyLabel(reason: BlockReason, event: PublicEvent): string {
  const free =
    reason === "open" &&
    event.tiers.length > 0 &&
    event.tiers.every((tier) => tier.pricePesewas === 0) &&
    event.tiers.some((tier) => tier.remaining > 0);
  switch (reason) {
    case "open":
      return free ? "Claim a free ticket" : "Get tickets";
    case "waitlist_offer":
      return "Join the waitlist";
    case "waitlist_joined":
      return "You're on the waitlist";
    case "paused":
    case "sales_held":
      return "Sales paused";
    case "cancelled":
    case "ended":
    case "sales_ended":
      return "Sales ended";
    case "sold_out":
    case "display_only":
    case "private":
      return "Get tickets";
    default: {
      const unreachable: never = reason;
      return unreachable;
    }
  }
}

/** Related rows sit above the description when the event itself is not on sale. */
export function relatedFirst(reason: BlockReason): boolean {
  switch (reason) {
    case "sales_ended":
    case "ended":
    case "cancelled":
    case "sold_out":
    case "waitlist_offer":
    case "waitlist_joined":
      return true;
    case "private":
    case "paused":
    case "sales_held":
    case "display_only":
    case "open":
      return false;
    default: {
      const unreachable: never = reason;
      return unreachable;
    }
  }
}
