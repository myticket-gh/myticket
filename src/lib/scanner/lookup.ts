export type GuestRow = {
  token: string;
  holderName: string;
  phoneLast4: string;
  tierName?: string;
};

/** Name match, or the last four phone digits the gate pack is allowed to hold. */
export function findGuests<T extends GuestRow>(guests: T[], query: string): T[] {
  const text = query.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  if (text.length < 2 && digits.length < 4) return [];
  const last4 = digits.slice(-4);
  return guests.filter((guest) => {
    const nameHit = text.length > 1 && guest.holderName.toLowerCase().includes(text);
    const phoneHit = digits.length >= 4 && guest.phoneLast4 === last4;
    return nameHit || phoneHit;
  });
}
