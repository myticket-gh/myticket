"use client";

function stamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, " ").replace(/[,;]/g, (char) => `\\${char}`);
}

function ics(title: string, startsAt: string, endsAt: string, venue: string): string {
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//My Ticket//Date change//EN",
    "BEGIN:VEVENT",
    `DTSTART:${stamp(startsAt)}`,
    `DTEND:${stamp(endsAt)}`,
    `SUMMARY:${icsText(title)}`,
    venue ? `LOCATION:${icsText(venue)}` : "",
    "BEGIN:VALARM",
    "TRIGGER:-PT3H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Event reminder",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}

export function CalendarLinks({
  title,
  startsAt,
  endsAt,
  venue,
}: {
  title: string;
  startsAt: string;
  endsAt: string;
  venue?: string;
}) {
  if (!startsAt) return null;
  const end = endsAt || new Date(new Date(startsAt).getTime() + 3 * 60 * 60 * 1000).toISOString();
  const startKey = stamp(startsAt);
  const endKey = stamp(end);
  const text = encodeURIComponent(title);
  const where = encodeURIComponent(venue ?? "");
  const file = ics(title, startsAt, end, venue ?? "");
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${startKey}/${endKey}&location=${where}`;
  const outlook = `https://outlook.live.com/calendar/0/deeplink/compose?subject=${text}&startdt=${encodeURIComponent(startsAt)}&enddt=${encodeURIComponent(end)}&location=${where}`;
  return (
    <section aria-labelledby="add-to-calendar">
      <h2 id="add-to-calendar">Add the new date</h2>
      <p>A reminder is set for 3 hours before the start.</p>
      <p>
        <a href={file}>Apple Calendar</a>
        {" · "}
        <a href={google}>Google Calendar</a>
        {" · "}
        <a href={outlook}>Outlook</a>
        {" · "}
        <a href={file} download="event.ics">
          Download .ics
        </a>
      </p>
    </section>
  );
}
