import { eventIcsHref, googleCalendarHref } from "@/lib/events/calendar";

export function CalendarActions({
  title,
  startsAt,
  endsAt,
  venue,
}: {
  title: string;
  startsAt: string;
  endsAt: string;
  venue: string;
}) {
  if (!startsAt) return null;
  const file = eventIcsHref({ title, startsAt, endsAt, venue });
  const google = googleCalendarHref({ title, startsAt, endsAt, venue });
  return (
    <div className="ev-actions">
      <a className="sc-btn sc-btn-secondary" href={file} download="event.ics">
        Add to calendar
      </a>
      <a className="sc-btn sc-btn-secondary" href={google}>
        Google Calendar
      </a>
    </div>
  );
}
