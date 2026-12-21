import { notFound } from "next/navigation";

import { CouponDetailScreen } from "@/components/organizer/tools/Screens";
import { formatCedis } from "@/lib/fees/quote";
import { loadCoupons, noticeText } from "@/lib/organizer/actions";
import { openSetup } from "@/lib/organizer/setup-page";
import { couponListItem } from "@/lib/organizer/tools-model";

export default async function CouponDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; code: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id, code } = await params;
  const query = await searchParams;
  const { event, name, publicHref } = await openSetup(id);
  const coupons = await loadCoupons(event.id);
  const coupon = coupons.find((item) => item.code.toUpperCase() === decodeURIComponent(code).toUpperCase());
  if (!coupon) notFound();
  const item = couponListItem(coupon);
  const perUse =
    coupon.kind === "percent"
      ? Math.round(((event.tiers.find((tier) => tier.pricePesewas > 0)?.pricePesewas ?? 0) * (coupon.percent_off ?? 0)) / 100)
      : (coupon.amount_off_pesewas ?? 0);
  return (
    <CouponDetailScreen
      live
      eventId={event.id}
      organiserName={name}
      viewHref={publicHref}
      backHref={`/organizer/events/${event.id}/coupons`}
      code={coupon.code}
      used={coupon.uses}
      limit={coupon.max_uses ?? null}
      discountGiven={formatCedis(perUse * coupon.uses)}
      detail={item.detail}
      redemptions={[]}
      notice={noticeText(query.notice)}
    />
  );
}
