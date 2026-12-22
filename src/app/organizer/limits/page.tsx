import { LimitsScreen } from "@/components/organizer/money/MoneyScreens";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function HowLimitsWorkPage() {
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === "e-paused") ?? data.events[0];
  return (
    <LimitsScreen
      organiserName={"name" in data && data.name ? data.name : "Organiser"}
      requestHref={event ? `/organizer/events/${event.id}/limit` : "/organizer"}
    />
  );
}
