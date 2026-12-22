export const MONEY_FRAMES = ["rp1", "rp1w", "sx1", "sx2", "po3", "db1", "db2", "db3"] as const;

export type MoneyFrameId = (typeof MONEY_FRAMES)[number];

export function isMoneyFrame(state: string): state is MoneyFrameId {
  return (MONEY_FRAMES as readonly string[]).includes(state);
}

export function moneyPreviewHref(id: MoneyFrameId): string {
  return `/preview/g1/${id}`;
}
