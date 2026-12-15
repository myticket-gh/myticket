import { EmptySales } from "@/components/organizer/frames/EmptySales";
import { GuestsScreen } from "@/components/organizer/frames/GuestsScreen";
import { TicketsScreen } from "@/components/organizer/frames/TicketsScreen";
import { SAMPLE_EVENT, SAMPLE_GUESTS, SAMPLE_NOW, SAMPLE_TIERS } from "@/lib/organizer/frame-model";

const FRAMES = ["m1", "m2", "m8", "m8d", "m9", "es4"] as const;

export type OrganiserFrameId = (typeof FRAMES)[number];

export function isOrganiserFrame(state: string): state is OrganiserFrameId {
  return (FRAMES as readonly string[]).includes(state);
}

export function OrganiserPreview({ id }: { id: OrganiserFrameId }) {
  if (id === "m1" || id === "m2") {
    return (
      <TicketsScreen
        live={false}
        eventId="preview"
        backHref="/organizer"
        doneHref="/organizer"
        publicHref="/e/example-highlife"
        organiserName={SAMPLE_EVENT.organiserName}
        tiers={SAMPLE_TIERS}
        startEditing={id === "m2" ? "early" : null}
        periodsStored
        notice={null}
        nowIso={SAMPLE_NOW.toISOString()}
      />
    );
  }
  if (id === "m8" || id === "m8d" || id === "m9") {
    return (
      <GuestsScreen
        live={false}
        eventId="preview"
        backHref="/organizer"
        publicHref="/e/example-highlife"
        organiserName={SAMPLE_EVENT.organiserName}
        guests={SAMPLE_GUESTS}
        initialQuery=""
        start={id === "m8d" ? "download" : id === "m9" ? "detail" : "list"}
        frameList
        countOverride={{ going: 11, checkedIn: 0, notGoing: 1, shown: 11 }}
        csvHref="/preview/g1/m8d/csv"
        notice={null}
        gap={null}
      />
    );
  }
  if (id === "es4") {
    return (
      <EmptySales
        title={SAMPLE_EVENT.title}
        when={SAMPLE_EVENT.when}
        sold={SAMPLE_EVENT.sold}
        capacity={SAMPLE_EVENT.capacity}
        path={SAMPLE_EVENT.path}
        backHref="/organizer"
        organiserName={SAMPLE_EVENT.organiserName}
        posterHref="/preview/g1/es4/poster"
        framed
      />
    );
  }
  const never: never = id;
  return never;
}
