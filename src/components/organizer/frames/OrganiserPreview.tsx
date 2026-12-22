import { EmptySales } from "@/components/organizer/frames/EmptySales";
import { GuestsScreen } from "@/components/organizer/frames/GuestsScreen";
import { TicketsScreen } from "@/components/organizer/frames/TicketsScreen";
import {
  DashboardFreeScreen,
  GETTING_IN,
  GettingInScreen,
  ManageFreeScreen,
  PayoutChangedScreen,
  PayoutChangeScreen,
  PromotersScreen,
  SAMPLE_ORGANISER,
  samplePromoters,
  ShareScreen,
  TicketQrScreen,
  WhatsappScreen,
} from "@/components/organizer/manage/Screens";
import {
  EventDashboardScreen,
  GetPaidFixScreen,
  GetPaidPendingScreen,
  GetPaidSetupScreen,
  LimitRequestScreen,
  LimitSentScreen,
  LimitsScreen,
  PayoutsScreen,
  previewPayoutRows,
  SalesPausedScreen,
  SAMPLE_EVENT as MONEY_EVENT,
  SAMPLE_NOTE,
  SAMPLE_ORGANISER as MONEY_ORGANISER,
} from "@/components/organizer/money/MoneyScreens";
import { SAMPLE_EVENT, SAMPLE_GUESTS, SAMPLE_NOW, SAMPLE_TIERS } from "@/lib/organizer/frame-model";

const FRAMES = [
  "m1",
  "m2",
  "m8",
  "m8d",
  "m9",
  "es4",
  "m16",
  "m18",
  "wm1",
  "qp1",
  "pl1",
  "pl2",
  "m0f",
  "s10f",
  "po1",
  "po2",
  "s17",
  "s18",
  "s10",
  "sp2",
  "gp1",
  "me2",
  "lm1",
  "lr1",
  "lr2",
] as const;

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
  if (id === "m16") {
    return (
      <GettingInScreen
        live={false}
        eventId="preview"
        venue="Skybar 25, Cantonments"
        instructions={GETTING_IN}
        holdersOnly={false}
        countLabel="178 / 500"
        backHref="/organizer"
        viewHref="/e/accra-sunset-sessions"
        organiserName={SAMPLE_ORGANISER}
      />
    );
  }
  if (id === "m18") {
    return (
      <TicketQrScreen
        eventId="preview"
        title="Accra Sunset Sessions"
        fixedQr={false}
        walletBackup
        locked={false}
        backHref="/organizer"
        viewHref="/e/accra-sunset-sessions"
        organiserName={SAMPLE_ORGANISER}
      />
    );
  }
  if (id === "wm1") {
    return (
      <WhatsappScreen
        eventId="preview"
        sales
        code="SUNSET19"
        canEdit
        slug="sunset19"
        backHref="/organizer"
        viewHref="/e/accra-sunset-sessions"
        organiserName={SAMPLE_ORGANISER}
      />
    );
  }
  if (id === "qp1") {
    return (
      <ShareScreen
        eventId="preview"
        title="Accra Sunset Sessions"
        whenLine="Sat 19 Dec, 4 PM · Skybar 25"
        code="sunset19"
        posterTitle={"ACCRA SUNSET\nSESSIONS"}
        backHref="/organizer"
        viewHref="/e/accra-sunset-sessions"
        organiserName={SAMPLE_ORGANISER}
        pdfHref="/preview/g1/qp1/poster"
        pngHref="/preview/g1/qp1/qr"
      />
    );
  }
  if (id === "pl1" || id === "pl2") {
    return (
      <PromotersScreen
        eventId="preview"
        code="sunset19"
        rows={samplePromoters()}
        sheet={id === "pl2"}
        backHref="/preview/g1/pl1"
        viewHref="/e/accra-sunset-sessions"
        organiserName={SAMPLE_ORGANISER}
        eventTitle="Accra Sunset Sessions"
        newHref="/preview/g1/pl2"
        closeHref="/preview/g1/pl1"
        defaultName={id === "pl2" ? "Ama · Snapchat" : ""}
        defaultCode={id === "pl2" ? "ama" : ""}
      />
    );
  }
  if (id === "m0f") {
    return (
      <ManageFreeScreen
        title="Grace Church Carols"
        when="Thu 24 Dec · 6 PM · Free event"
        used={92}
        allowance={100}
        going={92}
        hosts={2}
        packHref="/organizer/events/e-free"
        guestsHref="/organizer/events/e-free/guests"
        hostsHref="/organizer/events/e-free/gate"
        backHref="/organizer"
        viewHref="/e/example-listening"
        organiserName={SAMPLE_ORGANISER}
      />
    );
  }
  if (id === "s10f") {
    return (
      <DashboardFreeScreen
        title="Grace Church Carols"
        when="Thu 24 Dec · 24 days to go"
        used={92}
        allowance={100}
        today={14}
        packHref="/organizer/events/e-free"
        gateHref="/organizer/events/e-free/gate"
        guestsHref="/organizer/events/e-free/guests"
        shareHref="/preview/g1/qp1"
        backHref="/organizer"
        viewHref="/e/example-listening"
        organiserName={SAMPLE_ORGANISER}
      />
    );
  }
  if (id === "po1") {
    return (
      <PayoutChangeScreen
        label="MTN MoMo 024 ••• 0142 · KWESI ASANTE"
        accountName="Kwesi Asante"
        newNumber="+233 20 555 0177"
        backHref="/organizer/payouts"
        organiserName={SAMPLE_ORGANISER}
      />
    );
  }
  if (id === "po2") {
    return (
      <PayoutChangedScreen
        networkLabel="MTN MoMo"
        newMasked="020 ••• 0177"
        changedLabel="Tue 1 Dec, 10:43 AM"
        pendingPesewas={75_000}
        oldMasked="024 ••• 0142"
        email="kwesi@kasa.example"
        backHref="/organizer/payouts?history=1"
        organiserName={SAMPLE_ORGANISER}
      />
    );
  }
  if (id === "s17") {
    return (
      <GetPaidSetupScreen
        organiserName={MONEY_ORGANISER}
        accountName="Kwesi Asante"
        defaultNumber="+233  24 555 0142"
        ghanaCard="GHA-712345678-3"
        preview
      />
    );
  }
  if (id === "s18") {
    return <GetPaidPendingScreen organiserName={MONEY_ORGANISER} recipientLine="MTN MoMo 024 ••• 0142 · KWESI ASANTE" />;
  }
  if (id === "s10") {
    return (
      <EventDashboardScreen
        organiserName={MONEY_ORGANISER}
        title={MONEY_EVENT}
        when="Sat 19 Dec · 21 days to go"
        salesPesewas={275_000}
        sold={11}
        capacity={300}
        today={3}
        todayPesewas={75_000}
        daysToGo={21}
        heldPesewas={275_000}
        paidOutPesewas={0}
        recipientLine="MTN MoMo 024 ••• 0142 · Kwesi Asante"
        releaseBadge="Paid Wed 23 Dec"
        meter={{ usedPesewas: 275_000, capPesewas: 300_000, over: false, graduated: false }}
        shareHref="/preview/g1/qp1"
        gateHref="/organizer/events/e-highlife/gate"
        guestsHref="/organizer/events/e-highlife/guests"
        ordersHref="/organizer/events/e-highlife/guests"
        backHref="/organizer"
        viewHref="/e/accra-sunset-sessions"
        preview
      />
    );
  }
  if (id === "sp2") {
    return (
      <SalesPausedScreen
        organiserName={MONEY_ORGANISER}
        title={MONEY_EVENT}
        meter={{ usedPesewas: 300_000, capPesewas: 300_000, over: false, graduated: false }}
        waitlist={12}
        backHref="/preview/g1/s10"
        limitHref="/preview/g1/lr1"
        supportHref="/contact"
      />
    );
  }
  if (id === "gp1") {
    return (
      <GetPaidFixScreen
        organiserName={MONEY_ORGANISER}
        accountName="KWESI ASANTE"
        momoName="K. ASANTE ENTERPRISES"
        defaultNumber="+233  24 555 0142"
        preview
      />
    );
  }
  if (id === "me2") {
    return (
      <PayoutsScreen
        organiserName={MONEY_ORGANISER}
        summary={{
          heldPesewas: 275_000,
          paidOutPesewas: 0,
          inReviewPesewas: 0,
          recipient: { label: "MTN MoMo 024 ••• 0142 · Kwesi Asante", network: "mtn" },
        }}
        rows={previewPayoutRows()}
        preview
        canChange
        signedIn
      />
    );
  }
  if (id === "lm1") {
    return <LimitsScreen organiserName={MONEY_ORGANISER} requestHref="/preview/g1/lr1" />;
  }
  if (id === "lr1") {
    return (
      <LimitRequestScreen
        organiserName={MONEY_ORGANISER}
        eventId="preview"
        meter={{ usedPesewas: 300_000, capPesewas: 300_000, over: false, graduated: false }}
        note={SAMPLE_NOTE}
        preview
        verified
        backHref="/preview/g1/sp2"
      />
    );
  }
  if (id === "lr2") {
    return (
      <LimitSentScreen
        organiserName={MONEY_ORGANISER}
        title={MONEY_EVENT}
        waitlist={12}
        paused
        backHref="/preview/g1/lr1"
        dashHref="/preview/g1/s10"
      />
    );
  }
  const never: never = id;
  return never;
}
