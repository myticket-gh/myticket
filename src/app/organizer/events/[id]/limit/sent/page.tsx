import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function LimitRequestSentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  return (
    <OrganiserChrome title="Request sent">
      <p className="meta">{event.title}</p>
      <p>We’ll reply by email within 1 working day. Sales stay paused until then.</p>
      <p>
        <Link className="btn btn-primary" href={`/organizer/events/${event.id}/dashboard`}>
          Back to dashboard
        </Link>
      </p>
    </OrganiserChrome>
  );
}
