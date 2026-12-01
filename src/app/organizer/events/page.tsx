import Link from "next/link";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function EventList() {
  const data = await loadOrganiser();
  return (
    <OrganiserChrome title="Events">
      {!data.signedIn ? (
        <p>
          <Link href="/auth/sign-in?next=/organizer/events">Sign in</Link>
        </p>
      ) : (
        <ul className="nav-list">
          {data.events.map((event) => (
            <li key={event.id}>
              <Link href={`/organizer/events/${event.id}`}>
                {event.title}
                {event.isExample ? " · Example" : ""} · {event.status}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </OrganiserChrome>
  );
}
