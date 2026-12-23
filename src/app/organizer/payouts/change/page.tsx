import { redirect } from "next/navigation";

import { PayoutChangeScreen } from "@/components/organizer/manage/Screens";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadPayoutAccount, memberIsOwner } from "@/lib/organizer/manage-data";

export default async function ChangePayoutPage() {
  const data = await loadOrganiser();
  if (!data.signedIn) redirect("/auth/sign-in?returnTo=/organizer/payouts/change");
  const owner = await memberIsOwner();
  if (!owner) redirect("/organizer/payouts");
  const account = await loadPayoutAccount();
  return (
    <PayoutChangeScreen
      label={account?.label ?? "No payout account on file"}
      accountName={account?.accountName ?? ""}
      newNumber=""
      backHref="/organizer/payouts"
      organiserName={"name" in data && data.name ? data.name : "Organiser"}
    />
  );
}
