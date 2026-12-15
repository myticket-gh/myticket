/** The event's free 100. A GH¢ 0 ticket, including a 100% coupon, uses one place per person. */
export const FREE_TICKET_ALLOWANCE = 100;

export function freeTicketRedemptionFits(input: {
  people: number;
  alreadyUsed: number;
  allowance?: number;
  packLeft?: number;
}): boolean {
  const allowance = input.allowance ?? FREE_TICKET_ALLOWANCE;
  const packLeft = Math.max(0, input.packLeft ?? 0);
  const need = Math.max(0, input.alreadyUsed + input.people - allowance);
  return packLeft >= need;
}
