const TIME_ZONE = "Africa/Accra";

export type EventSchedule = {
  phoneStart: string;
  phoneEnd: string;
  desktopDate: string;
  desktopTime: string;
  month: string;
  day: string;
  sheetWhen: string;
};

type ClockParts = {
  weekdayShort: string;
  weekdayLong: string;
  day: string;
  monthShort: string;
  monthLong: string;
  clock: string;
  clockShort: string;
  dayKey: string;
};

function cleanPeriod(value: string): string {
  return value.replace(/\./g, "").toUpperCase();
}

function readParts(date: Date): ClockParts {
  const bag = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "long",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => bag.find((item) => item.type === type)?.value ?? "";
  const hour = part("hour");
  const minute = part("minute");
  const period = cleanPeriod(part("dayPeriod"));
  const clock = `${hour}:${minute} ${period}`;
  const clockShort = minute === "00" ? `${hour} ${period}` : clock;
  return {
    weekdayShort: new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, weekday: "short" }).format(date),
    weekdayLong: part("weekday"),
    day: part("day"),
    monthShort: part("month"),
    monthLong: new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, month: "long" }).format(date),
    clock,
    clockShort,
    dayKey: new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date),
  };
}

function valid(iso: string): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Phone and desktop event-page dates. Accra is UTC+0 all year, so the desktop clock says GMT. */
export function eventSchedule(startsAt: string, endsAt: string): EventSchedule | null {
  const startDate = valid(startsAt);
  if (!startDate) return null;
  const start = readParts(startDate);
  const endDate = valid(endsAt);
  const end = endDate ? readParts(endDate) : null;
  const sameDay = Boolean(end && end.dayKey === start.dayKey);
  const phoneEnd = !end ? "" : sameDay ? `– ${end.clockShort}` : `– ${end.weekdayShort} ${end.day} ${end.monthShort}, ${end.clockShort}`;
  const desktopTime = !end
    ? `${start.clock} GMT`
    : sameDay
      ? `${start.clock} – ${end.clock} GMT`
      : `${start.clock} – ${end.weekdayShort} ${end.day} ${end.monthShort}, ${end.clock} GMT`;
  const phoneStart = `${start.weekdayShort} ${start.day} ${start.monthShort}, ${start.clockShort}`;
  return {
    phoneStart,
    phoneEnd,
    desktopDate: `${start.weekdayLong} ${start.day} ${start.monthLong}`,
    desktopTime,
    month: start.monthShort.toUpperCase(),
    day: start.day,
    sheetWhen: phoneEnd ? `${phoneStart} ${phoneEnd}` : phoneStart,
  };
}

export function venueCity(venue: string): string | null {
  const parts = venue.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  return parts[parts.length - 1] ?? null;
}
