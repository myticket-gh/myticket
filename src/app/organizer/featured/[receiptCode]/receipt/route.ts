import { featuredDatesLabel, formatFeaturedCedis, PLACEMENT_LABEL } from "@/lib/featured/model";
import { loadFeaturedReceipt } from "@/lib/featured/server";

export async function GET(_request: Request, { params }: { params: Promise<{ receiptCode: string }> }) {
  const { receiptCode } = await params;
  const slot = await loadFeaturedReceipt(receiptCode);
  if (!slot) return new Response("Receipt not found", { status: 404 });
  const body = [
    "My Ticket Featured receipt",
    `Receipt ${slot.receiptCode}`,
    `Placement ${PLACEMENT_LABEL[slot.placement]}`,
    `Dates ${featuredDatesLabel(slot.startDate, slot.endDate, slot.daysCount)}`,
    `Paid with ${slot.paymentMethodLabel ?? "MTN MoMo"}`,
    `Featured ${formatFeaturedCedis(slot.subtotalPesewas)}`,
    `Payment fee (1.95%) ${formatFeaturedCedis(slot.paymentFeePesewas)}`,
    `Total ${formatFeaturedCedis(slot.totalPesewas)}`,
    "If we say no, the Featured price goes back. The Payment fee is not refunded.",
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slot.receiptCode}.txt"`,
    },
  });
}
