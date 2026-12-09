function stamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, " ").replace(/[,;]/g, (char) => `\\${char}`);
}

export function eventIcs(input: { title: string; startsAt: string; endsAt: string; venue: string }): string {
  const end = input.endsAt || new Date(new Date(input.startsAt).getTime() + 3 * 60 * 60 * 1000).toISOString();
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//My Ticket//Event//EN",
    "BEGIN:VEVENT",
    `DTSTART:${stamp(input.startsAt)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${icsText(input.title)}`,
    input.venue ? `LOCATION:${icsText(input.venue)}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}

export function eventIcsHref(input: { title: string; startsAt: string; endsAt: string; venue: string }): string {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(eventIcs(input))}`;
}

export function googleCalendarHref(input: { title: string; startsAt: string; endsAt: string; venue: string }): string {
  const end = input.endsAt || new Date(new Date(input.startsAt).getTime() + 3 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${stamp(input.startsAt)}/${stamp(end)}`,
    location: input.venue,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
