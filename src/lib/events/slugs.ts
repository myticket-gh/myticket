/** Stable public slugs for the homepage fixed set. example-highlife and example-listening stay exact. */
export const HOMEPAGE_SLUGS = {
  detty: "detty-december-block-party",
  comedy: "kwakus-comedy-night",
  "highlife-sundays": "highlife-sundays-live",
  odonw: "odon-nnwom-an-evening-of-highlife-love-songs",
  food: "accra-food-and-wine-festival",
  "street-art": "street-art-walk",
  kids: "kids-christmas-fun-fair",
  brunch: "afrobeats-brunch",
  jazz: "jazz-at-the-lighthouse",
  yoga: "beach-yoga-at-sunrise",
  meetup: "tech-meetup-accra",
  gospel: "gospel-voices-carols-night",
  nye: "new-years-eve-countdown",
  fashion: "kumasi-fashion-week-accra-edition",
  laboma: "laboma-beach-closing-party",
  "highlife-new-year": "highlife-sundays-new-year-special",
  "photo-walk": "jamestown-photo-walk",
  "example-highlife": "example-highlife",
  "example-listening": "example-listening",
} as const;

export type HomepageSeedId = keyof typeof HOMEPAGE_SLUGS;

export function homepageSlug(id: string): string {
  const slug = HOMEPAGE_SLUGS[id as HomepageSeedId];
  if (!slug) throw new Error(`No public slug for ${id}`);
  return slug;
}

export function homepageHref(id: string): string {
  return `/e/${homepageSlug(id)}`;
}

export function homepageSeedId(slug: string): HomepageSeedId | null {
  const found = (Object.entries(HOMEPAGE_SLUGS) as [HomepageSeedId, string][]).find(([, value]) => value === slug);
  return found ? found[0] : null;
}
