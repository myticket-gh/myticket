export const dynamic = "force-dynamic";

export default async function PreviewRefundTicket({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const query = await searchParams;
  const refunded = query.state !== "progress";
  return (
    <main className="screen">
      <h1>{refunded ? "Ticket refunded" : "Refund in progress"}</h1>
      <p>
        {refunded
          ? "This ticket was refunded. The ticket price goes back within 14 working days. Fees are non-refundable."
          : "Your refund is in progress. Within 14 working days after it is approved. Fees are non-refundable."}
      </p>
      <p>This page does not show a QR code, a private key, or a backup code.</p>
    </main>
  );
}
