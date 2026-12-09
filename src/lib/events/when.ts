const TIME_ZONE = "Africa/Accra";

export type GhanaWhen = {
  day: string;
  time: string;
};

/** Africa/Accra labels. Accra is UTC+0 all year. */
export function ghanaWhen(iso: string): GhanaWhen | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .replace(/\u202f/g, " ");
  return { day, time: `${clock} Ghana time` };
}
