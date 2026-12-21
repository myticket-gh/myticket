import {
  CouponDetailScreen,
  CouponsScreen,
  CreateEventScreen,
  FreeTicketsScreen,
  HostsListScreen,
  NewCouponScreen,
  PacksScreen,
  UnlockScreen,
} from "@/components/organizer/tools/Screens";
import {
  SAMPLE_COUPONS,
  SAMPLE_LOCK_STAFF,
  SAMPLE_REDEMPTIONS,
  SAMPLE_TEAM,
  TOOLS_ORGANISER,
} from "@/lib/organizer/tools-model";

const FRAMES = ["c1", "s11", "fp1", "m3", "m4", "m5", "m10", "sc7"] as const;

export type ToolsFrameId = (typeof FRAMES)[number];

export function isToolsFrame(state: string): state is ToolsFrameId {
  return (FRAMES as readonly string[]).includes(state);
}

export function CreateToolsPreview({ id }: { id: ToolsFrameId }) {
  switch (id) {
    case "c1":
      return (
        <CreateEventScreen
          live={false}
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          notice={null}
          freeHref="/preview/g1/s11"
          datesHref="/preview/g1/c1m"
        />
      );
    case "s11":
      return (
        <FreeTicketsScreen
          live={false}
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          eventTitle="Carols by Candlelight"
          backHref="/preview/g1/c1"
          notice={null}
        />
      );
    case "fp1":
      return (
        <PacksScreen
          live={false}
          eventId="preview"
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          backHref="/preview/g1/s11"
          title="Grace Church Carols"
          used={92}
          allowance={100}
          notice={null}
        />
      );
    case "m3":
      return (
        <CouponsScreen
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          backHref="/organizer"
          createHref="/preview/g1/m4"
          detailBase="/preview/g1/m5"
          coupons={SAMPLE_COUPONS}
          notice={null}
        />
      );
    case "m4":
      return (
        <NewCouponScreen
          live={false}
          eventId="preview"
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          backHref="/preview/g1/m3"
          notice={null}
          sample
          tierName="General Admission"
          tierPrice={25000}
        />
      );
    case "m5":
      return (
        <CouponDetailScreen
          live={false}
          eventId="preview"
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          backHref="/preview/g1/m3"
          code="SUNSET20"
          used={3}
          limit={50}
          discountGiven="GH¢ 150.00"
          detail="20% off General Admission · ends Sat 12 Dec"
          redemptions={SAMPLE_REDEMPTIONS}
          notice={null}
        />
      );
    case "m10":
      return (
        <HostsListScreen
          live={false}
          eventId="preview"
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          backHref="/organizer"
          doneHref="/organizer"
          addHref="/preview/g1/m11"
          rolesHref="/preview/g1/m10r"
          people={SAMPLE_TEAM}
          notice={null}
          gap={null}
        />
      );
    case "sc7":
      return (
        <UnlockScreen
          live={false}
          eventId="preview"
          linkId="preview"
          organiserName={TOOLS_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          backHref="/preview/g1/m10"
          waitHref="/preview/g1/m10"
          people={SAMPLE_LOCK_STAFF}
        />
      );
    default: {
      const neverFrame: never = id;
      return neverFrame;
    }
  }
}
