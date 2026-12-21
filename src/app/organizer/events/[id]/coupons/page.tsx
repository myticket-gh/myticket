import { CouponsScreen } from "@/components/organizer/tools/Screens";
import { loadCoupons, noticeText } from "@/lib/organizer/actions";
import { openSetup } from "@/lib/organizer/setup-page";
import { couponListItem } from "@/lib/organizer/tools-model";

export default async function CouponsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, name, publicHref } = await openSetup(id);
  const coupons = (await loadCoupons(event.id)).map(couponListItem);
  return (
    <CouponsScreen
      organiserName={name}
      viewHref={publicHref}
      backHref={`/organizer/events/${event.id}`}
      createHref={`/organizer/events/${event.id}/coupons/new`}
      detailBase={`/organizer/events/${event.id}/coupons/`}
      coupons={coupons}
      notice={noticeText(query.notice)}
    />
  );
}
