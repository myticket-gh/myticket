import { SlotsScreen } from "@/components/featured/FeaturedScreens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadFeaturedSlots } from "@/lib/featured/server";

export default async function FeaturedSlotsPage() {
  const data = await loadOrganiser();
  const organiser = "name" in data && data.name ? data.name : "Organiser";
  const slots = await loadFeaturedSlots();
  const first = data.events[0];
  return (
    <SlotsScreen
      slots={slots}
      featuredHref={first ? `/organizer/events/${first.id}/featured` : "/organizer/events"}
      backHref="/organizer"
      organiser={organiser}
    />
  );
}
