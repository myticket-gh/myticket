import { PromotersScreen } from "@/components/organizer/manage/Screens";
import { ensureShareCode, loadPromoters, openManaged } from "@/lib/organizer/manage-data";

export default async function PromotersPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sheet?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const managed = await openManaged(id);
  const code = await ensureShareCode(managed.event.id, managed.shareCode);
  const rows = await loadPromoters(managed.event.id);
  const base = `/organizer/events/${managed.event.id}/promoters`;
  const publicHref = managed.event.visibility === "private" && managed.event.privateKey ? `/e/${managed.event.slug}?k=${managed.event.privateKey}` : `/e/${managed.event.slug}`;
  return (
    <PromotersScreen
      eventId={managed.event.id}
      code={code}
      rows={rows}
      sheet={query.sheet === "new"}
      backHref={`/organizer/events/${managed.event.id}`}
      viewHref={publicHref}
      organiserName={managed.organiserName}
      eventTitle={managed.event.title}
      newHref={`${base}?sheet=new`}
      closeHref={base}
    />
  );
}
