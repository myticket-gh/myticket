const CITIES = ["Accra", "Kumasi", "Tema", "Takoradi"] as const;
export type OrganiserCity = (typeof CITIES)[number];

/** Prefer the organiser name, then a real profile name, then the email local-part. Never a sample name. */
export function organiserDisplayName(input: {
  organiserName?: string | null;
  profileName?: string | null;
  email?: string | null;
}): string {
  const organiser = cleanName(input.organiserName);
  if (organiser) return organiser;
  const profile = cleanName(input.profileName);
  if (profile && !profile.includes("@")) return profile;
  const email = (profile.includes("@") ? profile : input.email ?? "").trim();
  const local = email.split("@")[0]?.trim() ?? "";
  if (local) return local;
  return "";
}

function cleanName(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function greetingFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

export function normaliseCity(value: string | null | undefined): OrganiserCity | null {
  const raw = (value ?? "").trim().toLowerCase();
  return CITIES.find((city) => city.toLowerCase() === raw) ?? null;
}

export function cityCookieName(eventId: string): string {
  return "mt_event_city_" + eventId.replace(/[^a-zA-Z0-9-]/g, "");
}

/** Last city named in the venue, used only when no saved city exists. */
export function cityFromVenue(venue: string): OrganiserCity {
  const lower = venue.toLowerCase();
  let best: OrganiserCity = "Accra";
  let bestAt = -1;
  for (const city of CITIES) {
    const at = lower.lastIndexOf(city.toLowerCase());
    if (at > bestAt) {
      best = city;
      bestAt = at;
    }
  }
  return bestAt >= 0 ? best : "Accra";
}

/** Reads one cookie value. Malformed percent-encoding returns undefined instead of throwing. */
export function readCookieValue(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key !== name) continue;
    try {
      return decodeURIComponent(rest.join("="));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function isStandInPoster(url: string | null | undefined): boolean {
  if (!url) return true;
  return url.includes("example-poster");
}
