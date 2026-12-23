/** Venue plus city, without repeating a city the venue already names. */
export function venueCityLine(venue: string, city: string): string {
  const place = venue.trim();
  const cityName = city.trim();
  if (!cityName) return place;
  if (!place) return cityName;
  const haystack = place.toLowerCase();
  const needle = cityName.toLowerCase();
  if (haystack === needle) return place;
  if (haystack.endsWith(`, ${needle}`) || haystack.endsWith(` ${needle}`) || haystack.endsWith(`· ${needle}`)) {
    return place;
  }
  return `${place} · ${cityName}`;
}
