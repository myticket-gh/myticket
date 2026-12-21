import { redirect } from "next/navigation";

import { verifyFeaturedPayment } from "@/lib/featured/server";

export default async function FeaturedReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string }>;
}) {
  const query = await searchParams;
  const reference = query.reference || query.trxref;
  if (!reference?.startsWith("ft_")) redirect("/organizer/featured");
  const marked = await verifyFeaturedPayment(reference);
  const code = marked && typeof marked === "object" && "receiptCode" in marked ? String(marked.receiptCode ?? "") : "";
  if (code) redirect(`/organizer/featured/${code}?reference=${reference}`);
  redirect("/organizer/featured");
}
