import { GuestsScreen } from "@/components/organizer/frames/GuestsScreen";
import {
  CouponScreen,
  DatesScreen,
  GuestSheet,
  HostsScreen,
  LineupScreen,
  RolesScreen,
} from "@/components/organizer/setup/Screens";
import { SAMPLE_EVENT, SAMPLE_GUESTS } from "@/lib/organizer/frame-model";
import {
  SAMPLE_ARTISTS,
  SAMPLE_COUPON_CODE,
  SAMPLE_COUPON_TIER,
  SAMPLE_DAYS,
  SAMPLE_GUEST,
  SAMPLE_HOST,
  SAMPLE_HOSTS,
  SAMPLE_NOTES,
  SAMPLE_ORGANISER,
  SAMPLE_PASSES,
} from "@/lib/organizer/setup-model";

const FRAMES = ["m4z", "m8g", "m10r", "m11", "c1l", "c1m"] as const;

export type SetupFrameId = (typeof FRAMES)[number];

export function isSetupFrame(state: string): state is SetupFrameId {
  return (FRAMES as readonly string[]).includes(state);
}

export function OrganiserSetupPreview({ id }: { id: SetupFrameId }) {
  switch (id) {
    case "m4z":
      return (
        <CouponScreen
          live={false}
          eventId="preview"
          backHref="/organizer"
          organiserName={SAMPLE_ORGANISER}
          viewHref="/e/example-highlife"
          tierName={SAMPLE_COUPON_TIER.name}
          tierPrice={SAMPLE_COUPON_TIER.pricePesewas}
          initialCode={SAMPLE_COUPON_CODE}
          notice={null}
          gap={null}
        />
      );
    case "m8g":
      return (
        <>
          <GuestsScreen
            live={false}
            eventId="preview"
            backHref="/organizer"
            publicHref="/e/example-highlife"
            organiserName={SAMPLE_EVENT.organiserName}
            guests={SAMPLE_GUESTS}
            initialQuery=""
            start="list"
            frameList
            countOverride={{ going: 11, checkedIn: 0, notGoing: 1, shown: 11 }}
            csvHref="/preview/g1/m8d/csv"
            notice={null}
            gap={null}
            addHref="/preview/g1/m8g"
            sheetOpen
          />
          <GuestSheet
            live={false}
            eventId="preview"
            closeHref="/preview/g1/m8"
            name={SAMPLE_GUEST.name}
            channel={SAMPLE_GUEST.channel}
            contact={SAMPLE_GUEST.contact}
          />
        </>
      );
    case "m10r":
      return (
        <RolesScreen
          backHref="/organizer"
          organiserName={SAMPLE_ORGANISER}
          viewHref="/e/example-highlife"
        />
      );
    case "m11":
      return (
        <HostsScreen
          live={false}
          eventId="preview"
          backHref="/organizer"
          rolesHref="/preview/g1/m10r"
          organiserName={SAMPLE_ORGANISER}
          viewHref="/e/example-highlife"
          people={SAMPLE_HOSTS}
          sheet={SAMPLE_HOST}
          closeHref="/preview/g1/m11"
          notice={null}
          gap={null}
        />
      );
    case "c1l":
      return (
        <LineupScreen
          live={false}
          eventId="preview"
          backHref="/organizer"
          organiserName={SAMPLE_ORGANISER}
          viewHref="/e/example-highlife"
          artists={SAMPLE_ARTISTS}
          age={SAMPLE_NOTES.age}
          dress={SAMPLE_NOTES.dress}
          doors={SAMPLE_NOTES.doors}
          reentry={SAMPLE_NOTES.reentry}
          parking={SAMPLE_NOTES.parking}
          access={SAMPLE_NOTES.access}
          notice={null}
          gap={null}
        />
      );
    case "c1m":
      return (
        <DatesScreen
          live={false}
          eventId="preview"
          backHref="/organizer"
          organiserName={SAMPLE_ORGANISER}
          viewHref="/e/example-highlife"
          span="several"
          days={SAMPLE_DAYS}
          passes={SAMPLE_PASSES}
          notice={null}
          gap={null}
        />
      );
    default: {
      const neverFrame: never = id;
      return neverFrame;
    }
  }
}
