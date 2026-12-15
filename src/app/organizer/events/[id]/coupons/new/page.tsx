import { CouponScreen } from "@/components/organizer/setup/Screens";
import { noticeText } from "@/lib/organizer/actions";
import { openSetup } from "@/lib/organizer/setup-page";

export default async function NewCouponPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { event, name, publicHref } = await openSetup(id);
  const tier = event.tiers.find((item) => item.pricePesewas > 0) ?? event.tiers[0];
  return (
    <CouponScreen
      live
      eventId={event.id}
      backHref={`/organizer/events/${event.id}`}
      organiserName={name}
      viewHref={publicHref}
      tierName={tier?.name ?? "Ticket"}
      tierPrice={tier?.pricePesewas ?? 0}
      initialCode=""
      notice={noticeText(query.notice)}
      gap={null}
    />
  );
}
