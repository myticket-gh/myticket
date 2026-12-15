export const BUYER_PREVIEW_IDS = [
  "s06",
  "s06a",
  "free",
  "s06L",
  "s06R",
  "duplicate",
  "pw1",
  "pw1a",
  "a12",
  "s07",
  "s07a",
  "mt1",
  "mt2",
  "s07m",
  "tk1",
  "tk2",
  "tk3",
  "tk4",
  "tk5",
  "tk6",
  "tk7",
  "w1",
  "w1a",
  "pass-missing",
  "pass-error",
] as const;

export type BuyerPreviewId = (typeof BUYER_PREVIEW_IDS)[number];

export function buyerPreviewId(state: string): BuyerPreviewId | null {
  return (BUYER_PREVIEW_IDS as readonly string[]).includes(state) ? (state as BuyerPreviewId) : null;
}
