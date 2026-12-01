import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { formatCedis } from "@/lib/fees/quote";
import { loadOrganiser, loadSales } from "@/lib/organizer/actions";

export default async function SalesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const sales = await loadSales(id);
  return (
    <OrganiserChrome title={`Sales · ${event.title}`}>
      {event.isExample ? <p className="badge">Example</p> : null}
      <p>Guest phone numbers and emails are not shown here.</p>
      <ul>
        <li>Tickets sold: {sales.ticketsSold}</li>
        <li>Ticket price total: {formatCedis(sales.facePesewas)}</li>
        <li>Guests paid: {formatCedis(sales.buyerTotalPesewas)}</li>
        <li>Ticket price total today: {formatCedis(sales.todayFacePesewas)}</li>
      </ul>
    </OrganiserChrome>
  );
}
