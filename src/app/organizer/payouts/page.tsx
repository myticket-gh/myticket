import Link from "next/link";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import {
  MoneyLoadError,
  PayoutHistoryList,
  PayoutRecipientLine,
  PayoutSummaryStrip,
} from "@/components/organizer/MoneyPanels";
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
        organiserName={"name" in data && data.name ? data.name : "Organiser"}
      />
    );
  }

  return (
    <OrganiserChrome title="Payouts" wide>
      {!data.signedIn ? (
        <p>
          <Link href="/auth/sign-in?next=/organizer/payouts">Sign in</Link> to see payout history.
        </p>
      ) : (
        <>
          <p className="meta">History and statement.</p>
          {payoutLoad.status === "error" ? (
            <MoneyLoadError screen="payouts" />
          ) : (
            <>
              <PayoutSummaryStrip summary={payoutLoad.summary} />
              <PayoutRecipientLine summary={payoutLoad.summary} />
            </>
          )}
          <h2>By event</h2>
          <PayoutHistoryList rows={history} />
          <p className="meta">
            Amounts are your ticket prices. Booking and payment fees are not part of your payout. We pay out 72 hours after
            each event ends when nothing is open.
          </p>
          <p>
            <Link href="/organizer/events">Back to events</Link>
            {owner ? (
              <>
                {" · "}
                <Link href="/organizer/payouts/change">Change payout account</Link>
              </>
            ) : null}
          </p>
        </>
      )}
    </OrganiserChrome>
  );
}