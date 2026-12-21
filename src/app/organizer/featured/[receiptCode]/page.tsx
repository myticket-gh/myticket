import { notFound } from "next/navigation";

import { ReceiptScreen } from "@/components/featured/FeaturedScreens";
import { receiptView } from "@/lib/featured/page";
import { loadFeaturedReceipt, verifyFeaturedPayment } from "@/lib/featured/server";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function FeaturedReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ receiptCode: string }>;
  searchParams: Promise<{ reference?: string; trxref?: string }>;
}) {
  const { receiptCode } = await params;
  const query = await searchParams;
  const returned = query.reference || query.trxref;
  if (returned?.startsWith("ft_")) {
    await verifyFeaturedPayment(returned);
  }
  const slot = await loadFeaturedReceipt(receiptCode);
  if (!slot) notFound();
  const data = await loadOrganiser();
  const organiser = "name" in data && data.name ? data.name : "Organiser";
  return (
    <ReceiptScreen
      receipt={receiptView(slot)}
      downloadHref={`/organizer/featured/${slot.receiptCode}/receipt`}
      slotsHref="/organizer/featured"
      organiser={organiser}
    />
  );
}
