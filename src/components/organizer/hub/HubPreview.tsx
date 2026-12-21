import {
  CancelEventScreen,
  CancelledManageScreen,
  DateBlockedScreen,
  DateMoveScreen,
  EventActionsSheet,
  ManageHubScreen,
  MyEventsScreen,
  SAMPLE_ORGANISER,
  SAMPLE_TIERS,
  StartScreen,
  VisibilityScreen,
  sampleManageLinks,
} from "./Screens";

const HUB_FRAMES = ["m0", "m13", "m14", "m15", "s16", "me1", "md1", "m0c", "md2"] as const;

export type HubFrameId = (typeof HUB_FRAMES)[number];

export function isHubFrame(state: string): state is HubFrameId {
  return (HUB_FRAMES as readonly string[]).includes(state);
}

const BASE = "/organizer/events/preview";

export function HubPreview({ id }: { id: HubFrameId }) {
  if (id === "m0" || id === "m13") {
    return (
      <>
        <ManageHubScreen
          organiserName={SAMPLE_ORGANISER}
          viewHref="/e/accra-sunset-sessions"
          backHref="/preview/g1/me1"
          title="Accra Sunset Sessions"
          when="Sat 19 Dec, 4 PM – 1 AM · Public"
          sold={11}
          capacity={300}
          salesPesewas={275_000}
          checkedIn={0}
          dashboardHref={`${BASE}/dashboard`}
          shareHref={`${BASE}/share`}
          editHref="/organizer/events/new"
          scanHref={`${BASE}/gate`}
          ticketsHref={`${BASE}/tickets`}
          addTicketHref={`${BASE}/tickets`}
          links={sampleManageLinks(BASE)}
          tiers={SAMPLE_TIERS}
          actionsHref="/preview/g1/m13"
          overlay={
            id === "m13" ? (
              <EventActionsSheet
                title="Accra Sunset Sessions"
                closeHref="/preview/g1/m0"
                editHref="/organizer/events/new"
                dateHref="/preview/g1/md1"
                duplicateHref="/organizer/events/new"
                cancelHref="/preview/g1/m14"
                changesLeft={2}
              />
            ) : null
          }
        />
      </>
    );
  }
  if (id === "m14") {
    return (
      <CancelEventScreen
        organiserName={SAMPLE_ORGANISER}
        title="Accra Sunset Sessions"
        closeHref="/preview/g1/m0"
        keepHref="/preview/g1/m0"
        orders={11}
        refundPesewas={275_000}
        bookingPesewas={18_150}
        paymentPesewas={5_830}
        heldPesewas={275_000}
        paidOutPesewas={0}
        confirmSlot={
          <div className="hb-cancel-confirm">
            <label className="hb-label" htmlFor="cancel-word">
              Type CANCEL to confirm
            </label>
            <input className="hb-field" id="cancel-word" defaultValue="" placeholder="CANCEL" readOnly />
          </div>
        }
      />
    );
  }
  if (id === "m15") {
    return (
      <VisibilityScreen
        organiserName={SAMPLE_ORGANISER}
        backHref="/preview/g1/m0"
        viewHref="/e/accra-sunset-sessions"
        eventId="preview"
        visibility="public"
        capacity={300}
        waitlist
        live={false}
      />
    );
  }
  if (id === "s16") {
    return <StartScreen organiserName={SAMPLE_ORGANISER} firstName="Kwesi" initial="K" />;
  }
  if (id === "me1") {
    return (
      <MyEventsScreen
        organiserName={SAMPLE_ORGANISER}
        backHref="/organizer"
        payoutLine="Next: GH¢ 750.00 on Mon 30 Nov"
        rows={[
          {
            href: "/preview/g1/m0",
            title: "Accra Sunset Sessions",
            when: "Sat 19 Dec · Skybar 25",
            amount: "GH¢ 2,750.00",
            sold: "11 / 300",
            status: "live",
            thumb: "SUN\nSET",
          },
          {
            href: "/organizer/events/new",
            title: "Kasa Christmas Brunch",
            when: "Fri 25 Dec · not published",
            status: "draft",
            thumb: "BRUNCH",
            thumbClass: "is-brunch",
            editHref: "/organizer/events/new",
          },
          {
            href: "/preview/g1/m0",
            title: "Sunset Sessions Vol. 2",
            when: "Sat 18 Oct · Free",
            sold: "180 went",
            status: "ended",
            thumb: "VOL\n2",
            thumbClass: "is-vol2",
          },
          {
            href: "/preview/g1/m0",
            title: "Sunset Sessions Vol. 1",
            when: "Sat 20 Sep · Free",
            sold: "96 went",
            status: "ended",
            thumb: "VOL\n1",
          },
        ]}
      />
    );
  }
  if (id === "md1") {
    return (
      <DateMoveScreen
        organiserName={SAMPLE_ORGANISER}
        backHref="/preview/g1/m13"
        subtitle="Accra Sunset Sessions · now Sat 19 Dec, 4 PM"
        changesLeft={2}
        startLabel="Sat 9 Jan 2027 · 4:00 PM"
        endLabel="Sun 10 Jan 2027 · 1:00 AM"
        untilLabel="Sun 28 Feb 2027"
        buyers={11}
        refundBy="Mon 14 Dec"
      />
    );
  }
  if (id === "md2") {
    return (
      <DateBlockedScreen
        organiserName={SAMPLE_ORGANISER}
        backHref="/preview/g1/m13"
        cancelHref="/preview/g1/m14"
        manageHref="/preview/g1/m0"
        subtitle="Accra Sunset Sessions · now Sat 9 Jan 2027, 4 PM"
        dayLabel="Sat 9 Jan"
      />
    );
  }
  return (
    <CancelledManageScreen
      organiserName={SAMPLE_ORGANISER}
      backHref="/preview/g1/me1"
      title="Accra Sunset Sessions"
      when="Sat 19 Dec · cancelled Fri 11 Dec"
      refundsHref="/organizer/events/preview/refunds"
      duplicateHref="/organizer/events/new"
      sent={9}
      total={11}
      waiting={2}
      heldPesewas={275_000}
    />
  );
}
