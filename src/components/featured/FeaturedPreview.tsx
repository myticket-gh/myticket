import { previewBaseId, SAMPLE_EVENT, SAMPLE_RECEIPT, SAMPLE_SLOTS, type FeaturedFrameId } from "@/lib/featured/model";

import { DatesScreen, PlacementScreen, PreviewScreen, ReceiptScreen, SlotsScreen } from "./FeaturedScreens";

export function FeaturedPreview({ id }: { id: FeaturedFrameId | string }) {
  const base = previewBaseId(id);
  const event = {
    id: "preview",
    title: SAMPLE_EVENT.title,
    when: SAMPLE_EVENT.when,
    whenLong: SAMPLE_EVENT.whenLong,
    dateLine: SAMPLE_EVENT.dateLine,
    venue: SAMPLE_EVENT.venue,
    organiser: SAMPLE_EVENT.organiser,
    city: SAMPLE_EVENT.city,
    category: SAMPLE_EVENT.category,
    eventDay: SAMPLE_EVENT.eventDay,
  };
  if (base === "fe1") {
    return <PlacementScreen preview event={event} placement="accra_homepage" nextHref="/preview/g1/fe2" backHref="/organizer" />;
  }
  if (base === "fe2") {
    return (
      <PreviewScreen
        preview
        event={event}
        placement="accra_homepage"
        changeHref="/preview/g1/fe1"
        datesHref="/preview/g1/p1"
        backHref="/preview/g1/fe1"
      />
    );
  }
  if (base === "p1") {
    return <DatesScreen preview event={event} placement="accra_homepage" backHref="/preview/g1/fe2" />;
  }
  if (base === "fe3") {
    return (
      <ReceiptScreen
        preview
        receipt={SAMPLE_RECEIPT}
        downloadHref="/preview/g1/fe3"
        slotsHref="/preview/g1/fe4"
        organiser={SAMPLE_EVENT.organiser}
      />
    );
  }
  return <SlotsScreen preview slots={SAMPLE_SLOTS} featuredHref="/preview/g1/fe1" backHref="/organizer" organiser={SAMPLE_EVENT.organiser} />;
}
