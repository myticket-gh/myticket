import Link from "next/link";

import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { PageChrome } from "@/components/shell/PageChrome";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function OrganizerRefundsPage() {
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate title="Refunds" returnTo="/organizer/refunds" />
      </PageChrome>
    );
  }
  return (
    <main className="screen organiser">
      <h1>Refunds</h1>
      <p>Open an event to review refund requests for that event.</p>
      {data.events.length === 0 ? (
        <p>No events yet. Refunds will show here after you create an event.</p>
      ) : (
        <ul>
          {data.events.map((event) => (
            <li key={event.id}>
              <Link href={"/organizer/events/" + event.id + "/refunds"}>{event.title}</Link>
            </li>
          ))}
        </ul>
      )}
      <p>
        <Link href="/organizer">Back to organiser</Link>
      </p>
    </main>
  );
}
