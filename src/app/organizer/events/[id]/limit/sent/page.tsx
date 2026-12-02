import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { loadOrganiser } from "@/lib/organizer/actions";
import { loadSalesLimit } from "@/lib/sales/limits";

export default async function LimitRequestSentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const organizerId = "organizerId" in data ? data.organizerId : undefined;
  const limit = await loadSalesLimit(organizerId, event.id);
  const meter = limit.status === "ok" ? limit.meter : null;
  const paused = meter != null && meter.usedPesewas >= meter.capPesewas;
  return (
    <OrganiserChrome title="Request sent">
      <p className="meta">{event.title}</p>
      <p>
        We’ll reply by email within 1 working day.
        {paused ? " Sales stay paused until then." : null}
      </p>
      <p>
        <Link className="btn btn-primary" href={`/organizer/events/${event.id}/dashboard`}>
          Back to dashboard
        </Link>
      </p>
    </OrganiserChrome>
  );
}
