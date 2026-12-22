import {
  GetPaidFixScreen,
  GetPaidPendingScreen,
  GetPaidSetupScreen,
} from "@/components/organizer/money/MoneyScreens";
import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";
import { loadPayoutAccount } from "@/lib/organizer/manage-data";
import { maskMomo } from "@/lib/organizer/money";

function networkLabel(network: string | undefined): string {
  if (network === "telecel") return "Telecel Cash";
  if (network === "at") return "AT Money";
  return "MTN MoMo";
}

export default async function GetPaid({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  const account = await loadPayoutAccount();
  const local = isLocalPreview() ? memoryStore().recipient : null;
  const status = notice === "needs_fix" || notice === "pending" ? notice : "recipientStatus" in data ? data.recipientStatus : null;
  const accountName = account?.accountName || local?.name || organiserName;
  const number = account?.accountNumber ?? "";
  const shownNumber = number ? `+233  ${number.replace(/\D/g, "").replace(/^233/, "").replace(/^0/, "").replace(/(\d{2})(\d{3})(\d{4})/, "$1 $2 $3")}` : "";

  if (status === "needs_fix") {
    return (
      <GetPaidFixScreen
        organiserName={organiserName}
        accountName={organiserName.toUpperCase()}
        momoName={(local?.name || accountName).toUpperCase()}
        defaultNumber={shownNumber}
        preview={false}
      />
    );
  }

  if (status === "pending") {
    const line = account
      ? `${networkLabel(account.network)} ${maskMomo(account.accountNumber)} · ${account.accountName.toUpperCase()}`
      : `${networkLabel(local?.network)} · ${(local?.name || organiserName).toUpperCase()}`;
    return <GetPaidPendingScreen organiserName={organiserName} recipientLine={line} />;
  }

  return (
    <GetPaidSetupScreen
      organiserName={organiserName}
      accountName={organiserName}
      defaultNumber={shownNumber}
      ghanaCard=""
      preview={false}
      notice={noticeText(notice)}
    />
  );
}
