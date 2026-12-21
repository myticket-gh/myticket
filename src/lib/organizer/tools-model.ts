import { formatCedis } from "@/lib/fees/quote";

export const TOOLS_ORGANISER = "Kasa Collective";

export const SAMPLE_COUPONS = [
  { code: "SUNSET20", detail: "20% off General Admission · ends 12 Dec", used: "3 of 50 used", status: "Active", tone: "ok" as const },
  { code: "KASAFAM", detail: "GH¢ 50.00 off any ticket · no end date", used: "1 of 10 used", status: "Active", tone: "ok" as const },
  { code: "EARLYDJ", detail: "15% off Early Bird · ended 6 Dec", used: "8 of 20 used", status: "Expired", tone: "off" as const },
  { code: "LEAKED10", detail: "10% off · switched off 2 Dec", used: "0 of 100 used", status: "Invalidated", tone: "bad" as const },
];

export const SAMPLE_REDEMPTIONS = [
  { name: "Efua Owusu", meta: "2 × GA · 28 Nov, 7:12 PM", amount: "− GH¢ 100.00", tone: "gold" as const },
  { name: "Yaw Boateng", meta: "1 × GA · 27 Nov, 1:40 PM", amount: "− GH¢ 50.00", tone: "ok" as const },
  { name: "Abena K.", meta: "1 × GA · 26 Nov, 9:03 AM", amount: "− GH¢ 50.00", tone: "sand" as const },
];

export const SAMPLE_TEAM = [
  { name: "Kwesi Asante (you)", meta: "Owner · gets payouts", badge: "Owner", tone: "owner" as const, initial: "K" },
  { name: "Esi Darko", meta: "esi@kasa.example · shown on page", badge: "Co-host", tone: "cohost" as const, initial: "E", lift: true },
  { name: "Prince Ofori", meta: "+233 20 000 5512 · invite sent", badge: "Gate scanner", tone: "gate" as const, initial: "P", trash: true },
];

export const SAMPLE_LOCK_STAFF = [
  { name: "Kwesi Asante", meta: "Owner", badge: "", tone: "owner" as const, initial: "K" },
  { name: "Yaw · Gate A", meta: "Gate staff · code entry locked", badge: "Locked", tone: "gold" as const, initial: "Y" },
  { name: "Esi · Gate B", meta: "Gate staff", badge: "Scanning", tone: "ok" as const, initial: "E" },
];

export type CouponListItem = {
  code: string;
  detail: string;
  used: string;
  status: string;
  tone: "ok" | "off" | "bad";
};

export function couponListItem(coupon: {
  code: string;
  kind: string;
  active: boolean;
  uses: number;
  percent_off?: number | null;
  amount_off_pesewas?: number | null;
  max_uses?: number | null;
  expires_at?: string | null;
}): CouponListItem {
  const expired = Boolean(coupon.expires_at && Date.parse(coupon.expires_at) <= Date.now());
  const status = !coupon.active ? "Invalidated" : expired ? "Expired" : "Active";
  const tone = status === "Active" ? "ok" : status === "Invalidated" ? "bad" : "off";
  const amount =
    coupon.kind === "percent"
      ? `${coupon.percent_off ?? 0}% off`
      : `${formatCedis(coupon.amount_off_pesewas ?? 0)} off`;
  const ends = coupon.expires_at
    ? `${expired ? "ended" : "ends"} ${new Date(coupon.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
    : "no end date";
  const limit = coupon.max_uses != null ? ` of ${coupon.max_uses}` : "";
  return {
    code: coupon.code,
    detail: `${amount} · ${ends}`,
    used: `${coupon.uses}${limit} used`,
    status,
    tone,
  };
}

export type TeamPerson = {
  name: string;
  meta: string;
  badge: string;
  tone: "owner" | "cohost" | "gate" | "gold" | "ok";
  initial: string;
  lift?: boolean;
  trash?: boolean;
};
