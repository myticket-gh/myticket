import { FreeTicketsScreen } from "@/components/organizer/tools/Screens";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";

export default async function NewFreeEvent({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  const name = "name" in data && data.name ? data.name : "Organiser";
  return (
    <FreeTicketsScreen
      live
      organiserName={name}
      viewHref="/organizer"
      eventTitle="Listening night"
      backHref="/organizer/events/new"
      notice={noticeText(notice)}
    />
  );
}
