import { PayoutsScreen } from "@/components/organizer/money/MoneyScreens";
import { PayoutChangedScreen } from "@/components/organizer/manage/Screens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadPayoutHold, memberIsOwner } from "@/lib/organizer/manage-data";
import { loadPayoutHistory, loadPayoutSummary } from "@/lib/organizer/money";

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<{ history?: string }> }) {
  const query = await searchParams;
  const data = await loadOrganiser();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const payoutLoad = await loadPayoutSummary(organizerId);
  const history = await loadPayoutHistory(
    organizerId,
    data.events.map((event) => ({
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      status: event.status,
    })),
  );

  const held = payoutLoad.status === "ok" ? payoutLoad.summary.heldPesewas : 0;
  const hold = query.history === "1" ? null : await loadPayoutHold(held);
  const owner = await memberIsOwner();
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  if (hold) {
    return (
      <PayoutChangedScreen
        networkLabel={hold.networkLabel}
        newMasked={hold.newMasked}
        changedLabel={hold.changedLabel}
        pendingPesewas={hold.pendingPesewas}
        oldMasked={hold.oldMasked}
        email={hold.email}
        backHref="/organizer/payouts?history=1"
        organiserName={organiserName}
      />
    );
  }

  return (
    <PayoutsScreen
      organiserName={organiserName}
      summary={payoutLoad.status === "ok" ? payoutLoad.summary : null}
      rows={history}
      preview={false}
      canChange={owner}
      error={payoutLoad.status === "error"}
      signedIn={data.signedIn}
    />
  );
}
