import { allInPesewas } from "@/lib/discover/format";
import { formatCedis } from "@/lib/fees/quote";
import { homepageHref } from "@/lib/events/slugs";

/** Africa/Accra is UTC+0 all year, so calendar dates are UTC dates. */
const TIME_ZONE = "Africa/Accra";

export const CITIES = ["Accra", "Kumasi", "Tema", "Takoradi"] as const;
export type CityId = (typeof CITIES)[number];

export const CATEGORIES = [
  { id: "music", name: "Music" },
  { id: "nightlife", name: "Nightlife" },
  { id: "food", name: "Food & drink" },
  { id: "art", name: "Arts & culture" },
  { id: "comedy", name: "Comedy" },
  { id: "church", name: "Church & gospel" },
  { id: "talk", name: "Conferences" },
  { id: "sport", name: "Sports & fitness" },
  { id: "family", name: "Family" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export type PriceBand = "any" | "free" | "under-100" | "100-to-500" | "over-500";

export type WhenFilter =
  | { kind: "any" }
  | { kind: "today" }
  | { kind: "tomorrow" }
  | { kind: "weekend" }
  | { kind: "date"; isoDate: string };

export type HomeFilters = {
  city: CityId;
  when: WhenFilter;
  category: CategoryId | "any";
  price: PriceBand;
  query: string;
};

type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

type Schedule =
  | { kind: "weekend"; day: "fri" | "sat" | "sun"; hour: number; minute: number }
  | { kind: "afterWeekend"; days: number; hour: number; minute: number }
  | { kind: "offset"; days: number; hour: number; minute: number }
  | { kind: "weekdayAfterOffset"; days: number; weekday: WeekdayIndex; hour: number; minute: number }
  | { kind: "annual"; month: number; day: number; hour: number; minute: number }
  | { kind: "monthWeekday"; month: number; weekday: WeekdayIndex; nth: number; hour: number; minute: number }
  | { kind: "nye" }
  | { kind: "sundayNearestNewYear"; hour: number; minute: number };

type Seed = {
  id: string;
  title: string;
  venue: string;
  city: CityId;
  category: CategoryId;
  pricePesewas: number;
  fromPrice: boolean;
  poster: string | null;
  posterWidth: number;
  posterHeight: number;
  featured: boolean;
  schedule: Schedule;
  href?: string;
};

export type HomeEvent = {
  id: string;
  title: string;
  venue: string;
  city: CityId;
  category: CategoryId;
  pricePesewas: number;
  priceLabel: string;
  fromPrice: boolean;
  poster: string | null;
  posterWidth: number;
  posterHeight: number;
  featured: boolean;
  startsAt: string;
  whenLabel: string;
  timeLabel: string;
  dayLabel: string;
  dayKey: string;
  href: string | null;
};

export type DayGroup = {
  dayKey: string;
  label: string;
  events: HomeEvent[];
};

export type CategoryCount = {
  id: CategoryId;
  name: string;
  count: number;
  thisWeek: number;
};

export type CityCount = {
  city: CityId;
  count: number;
};

export type HomeModel = {
  now: string;
  city: CityId;
  events: HomeEvent[];
  featured: HomeEvent[];
  weekend: HomeEvent[];
  comingUp: DayGroup[];
  categoryCounts: CategoryCount[];
  cityCounts: CityCount[];
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const POSTER = (name: string) => `/home/posters/${name}.jpg`;

const SEEDS: Seed[] = [
  {
    id: "detty",
    title: "Detty December Block Party",
    venue: "Labadi Beach, Accra",
    city: "Accra",
    category: "nightlife",
    pricePesewas: 25000,
    fromPrice: true,
    poster: POSTER("p01"),
    posterWidth: 800,
    posterHeight: 800,
    featured: true,
    schedule: { kind: "annual", month: 12, day: 19, hour: 20, minute: 0 },
  },
  {
    id: "comedy",
    title: "Kwaku’s Comedy Night",
    venue: "National Theatre, Accra",
    city: "Accra",
    category: "comedy",
    pricePesewas: 15000,
    fromPrice: true,
    poster: POSTER("p02"),
    posterWidth: 800,
    posterHeight: 800,
    featured: true,
    schedule: { kind: "offset", days: 12, hour: 19, minute: 30 },
  },
  {
    id: "highlife-sundays",
    title: "Highlife Sundays Live",
    venue: "Osu, Accra",
    city: "Accra",
    category: "music",
    pricePesewas: 10000,
    fromPrice: true,
    poster: POSTER("p03"),
    posterWidth: 800,
    posterHeight: 800,
    featured: true,
    schedule: { kind: "weekdayAfterOffset", days: 13, weekday: 0, hour: 16, minute: 0 },
  },
  {
    id: "odonw",
    title: "Ɔdɔ Nnwom: An Evening of Highlife Love Songs",
    venue: "Alliance Française, Airport Residential",
    city: "Accra",
    category: "music",
    pricePesewas: 12000,
    fromPrice: false,
    poster: POSTER("p04"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "weekend", day: "fri", hour: 19, minute: 0 },
  },
  {
    id: "food",
    title: "Accra Food & Wine Festival – Grand Tasting Weekend with Twelve Chefs and a Live Band",
    venue: "Accra International Conference Centre",
    city: "Accra",
    category: "food",
    pricePesewas: 1_250_000,
    fromPrice: true,
    poster: POSTER("p05"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "weekend", day: "sat", hour: 12, minute: 0 },
  },
  {
    id: "street-art",
    title: "Street Art Walk",
    venue: "Jamestown, Accra",
    city: "Accra",
    category: "art",
    pricePesewas: 0,
    fromPrice: false,
    poster: POSTER("p06"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "weekend", day: "sat", hour: 10, minute: 0 },
  },
  {
    id: "kids",
    title: "Kids’ Christmas Fun Fair",
    venue: "Black Star Square, Accra",
    city: "Accra",
    category: "family",
    pricePesewas: 5000,
    fromPrice: true,
    poster: POSTER("p09"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "monthWeekday", month: 12, weekday: 6, nth: 2, hour: 9, minute: 0 },
  },
  {
    id: "brunch",
    title: "Afrobeats Brunch",
    venue: "Oxford Street, Osu",
    city: "Accra",
    category: "nightlife",
    pricePesewas: 35000,
    fromPrice: true,
    poster: POSTER("p07"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "weekend", day: "sun", hour: 11, minute: 0 },
  },
  {
    id: "jazz",
    title: "Jazz at the Lighthouse",
    venue: "Jamestown Lighthouse, Accra",
    city: "Accra",
    category: "music",
    pricePesewas: 8000,
    fromPrice: false,
    poster: POSTER("p08"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "weekend", day: "sun", hour: 17, minute: 0 },
  },
  {
    id: "yoga",
    title: "Beach Yoga at Sunrise",
    venue: "Labadi Beach, Accra",
    city: "Accra",
    category: "sport",
    pricePesewas: 4000,
    fromPrice: false,
    poster: POSTER("p13"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "afterWeekend", days: 1, hour: 6, minute: 0 },
  },
  {
    id: "meetup",
    title: "Tech Meetup Accra: Building for Mobile Money",
    venue: "Impact Hub, Osu",
    city: "Accra",
    category: "talk",
    pricePesewas: 0,
    fromPrice: false,
    poster: POSTER("p11"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "afterWeekend", days: 3, hour: 18, minute: 30 },
  },
  {
    id: "gospel",
    title: "Gospel Voices Carols Night",
    venue: "Christ the King Church, Accra",
    city: "Accra",
    category: "church",
    pricePesewas: 6000,
    fromPrice: true,
    poster: POSTER("p10"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "annual", month: 12, day: 20, hour: 19, minute: 0 },
  },
  {
    id: "nye",
    title: "New Year’s Eve Countdown",
    venue: "Black Star Square, Accra",
    city: "Accra",
    category: "nightlife",
    pricePesewas: 20000,
    fromPrice: true,
    poster: POSTER("p14"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "nye" },
  },
  {
    id: "fashion",
    title: "Kumasi Fashion Week: Accra Edition",
    venue: "Kempinski Gold Coast City",
    city: "Accra",
    category: "art",
    pricePesewas: 45000,
    fromPrice: true,
    poster: POSTER("p12"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "afterWeekend", days: 20, hour: 20, minute: 0 },
  },
  {
    id: "laboma",
    title: "Laboma Beach Closing Party",
    venue: "Laboma Beach, Accra",
    city: "Accra",
    category: "nightlife",
    pricePesewas: 120000,
    fromPrice: true,
    poster: POSTER("p15"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "afterWeekend", days: 20, hour: 22, minute: 0 },
  },
  {
    id: "highlife-new-year",
    title: "Highlife Sundays: New Year Special",
    venue: "Osu, Accra",
    city: "Accra",
    category: "music",
    pricePesewas: 10000,
    fromPrice: true,
    poster: POSTER("p19"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "sundayNearestNewYear", hour: 16, minute: 0 },
  },
  {
    id: "photo-walk",
    title: "Jamestown Photo Walk",
    venue: "Jamestown, Accra",
    city: "Accra",
    category: "art",
    pricePesewas: 3000,
    fromPrice: false,
    poster: POSTER("p16"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "afterWeekend", days: 22, hour: 8, minute: 0 },
  },
  {
    id: "example-highlife",
    title: "Highlife Night",
    venue: "Pavilion, Accra",
    city: "Accra",
    category: "music",
    pricePesewas: 10000,
    fromPrice: true,
    poster: POSTER("p17"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "offset", days: 30, hour: 19, minute: 0 },
  },
  {
    id: "example-listening",
    title: "Free Listening Session",
    venue: "Yard, Accra",
    city: "Accra",
    category: "music",
    pricePesewas: 0,
    fromPrice: false,
    poster: POSTER("p18"),
    posterWidth: 800,
    posterHeight: 800,
    featured: false,
    schedule: { kind: "offset", days: 45, hour: 16, minute: 0 },
  },
];

type Stamp = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
};

function stampOf(date: Date): Stamp {
  const bag = new Map<string, string>();
  for (const part of new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(date)) {
    bag.set(part.type, part.value);
  }
  const weekdayLabel = bag.get("weekday") ?? "";
  const weekday = WEEKDAYS.indexOf(weekdayLabel as (typeof WEEKDAYS)[number]);
  if (weekday < 0) throw new Error(`Unexpected weekday ${weekdayLabel}`);
  const hourText = bag.get("hour") ?? "0";
  return {
    year: Number(bag.get("year")),
    month: Number(bag.get("month")),
    day: Number(bag.get("day")),
    hour: Number(hourText === "24" ? "0" : hourText),
    minute: Number(bag.get("minute")),
    weekday,
  };
}

function at(year: number, month: number, day: number, hour: number, minute: number): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
}

function addDays(year: number, month: number, day: number, days: number): { year: number; month: number; day: number } {
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

function dayKeyOf(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function friday(now: Date): { year: number; month: number; day: number } {
  const today = stampOf(now);
  const delta = today.weekday === 5 ? 0 : today.weekday === 6 ? -1 : today.weekday === 0 ? -2 : 5 - today.weekday;
  return addDays(today.year, today.month, today.day, delta);
}

function firstFuture(now: Date, years: number[], build: (year: number) => Date): Date {
  for (const year of years) {
    const candidate = build(year);
    if (candidate.getTime() > now.getTime()) return candidate;
  }
  throw new Error("No future date for this event");
}

function resolve(schedule: Schedule, now: Date): Date | null {
  switch (schedule.kind) {
    case "offset": {
      const today = stampOf(now);
      const day = addDays(today.year, today.month, today.day, schedule.days);
      return at(day.year, day.month, day.day, schedule.hour, schedule.minute);
    }
    case "weekend": {
      const start = friday(now);
      const extra = schedule.day === "fri" ? 0 : schedule.day === "sat" ? 1 : schedule.day === "sun" ? 2 : unreachable(schedule.day);
      const day = addDays(start.year, start.month, start.day, extra);
      return at(day.year, day.month, day.day, schedule.hour, schedule.minute);
    }
    case "afterWeekend": {
      const start = friday(now);
      const day = addDays(start.year, start.month, start.day, 2 + schedule.days);
      const candidate = at(day.year, day.month, day.day, schedule.hour, schedule.minute);
      const previous = addDays(day.year, day.month, day.day, -7);
      const earlier = at(previous.year, previous.month, previous.day, schedule.hour, schedule.minute);
      const today = stampOf(now);
      const earlierDay = stampOf(earlier);
      const stillAheadToday =
        schedule.days === 1 &&
        earlier.getTime() > now.getTime() &&
        earlierDay.year === today.year &&
        earlierDay.month === today.month &&
        earlierDay.day === today.day;
      return stillAheadToday ? earlier : candidate;
    }
    case "weekdayAfterOffset": {
      const today = stampOf(now);
      const offset = addDays(today.year, today.month, today.day, schedule.days);
      const current = new Date(Date.UTC(offset.year, offset.month - 1, offset.day)).getUTCDay();
      const extra = (schedule.weekday - current + 7) % 7;
      const day = addDays(offset.year, offset.month, offset.day, extra);
      const candidate = at(day.year, day.month, day.day, schedule.hour, schedule.minute);
      if (candidate.getTime() > now.getTime()) return candidate;
      const next = addDays(day.year, day.month, day.day, 7);
      return at(next.year, next.month, next.day, schedule.hour, schedule.minute);
    }
    case "annual": {
      const today = stampOf(now);
      return firstFuture(now, [today.year, today.year + 1], (year) => at(year, schedule.month, schedule.day, schedule.hour, schedule.minute));
    }
    case "monthWeekday": {
      const today = stampOf(now);
      return firstFuture(now, [today.year, today.year + 1], (year) => {
        const first = new Date(Date.UTC(year, schedule.month - 1, 1)).getUTCDay();
        const shift = (schedule.weekday - first + 7) % 7;
        const day = 1 + shift + (schedule.nth - 1) * 7;
        return at(year, schedule.month, day, schedule.hour, schedule.minute);
      });
    }
    case "nye": {
      const today = stampOf(now);
      return firstFuture(now, [today.year, today.year + 1], (year) => at(year, 12, 31, 21, 0));
    }
    case "sundayNearestNewYear": {
      const today = stampOf(now);
      return firstFuture(now, [today.year, today.year + 1, today.year + 2], (year) => {
        const jan1Weekday = new Date(Date.UTC(year, 0, 1)).getUTCDay();
        const forward = (7 - jan1Weekday) % 7;
        const delta = forward === 0 ? 0 : forward < jan1Weekday ? forward : -jan1Weekday;
        const day = addDays(year, 1, 1, delta);
        return at(day.year, day.month, day.day, schedule.hour, schedule.minute);
      });
    }
    default:
      return unreachable(schedule);
  }
}

function unreachable(value: never): never {
  throw new Error(`Unhandled schedule ${JSON.stringify(value)}`);
}

function formatDay(date: Date): string {
  const stamp = stampOf(date);
  const month = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, month: "short" }).format(date);
  return `${WEEKDAYS[stamp.weekday]} ${stamp.day} ${month}`;
}

/** Day-first Africa/Accra label for a yyyy-mm-dd value from the date picker. */
export function formatPickedDay(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = at(year, month, day, 12, 0);
  const stamp = stampOf(date);
  const monthName = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, month: "short" }).format(date);
  return `${WEEKDAYS[stamp.weekday]} ${stamp.day} ${monthName} ${stamp.year}`;
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .replace(/\u202f/g, " ");
}

export function formatHomePrice(pesewas: number, fromPrice = false): string {
  if (pesewas === 0) return "Free";
  const money = formatCedis(pesewas);
  return fromPrice ? `From ${money}` : money;
}

export function priceBand(pesewas: number): Exclude<PriceBand, "any"> {
  if (pesewas <= 0) return "free";
  if (pesewas < 10000) return "under-100";
  if (pesewas <= 50000) return "100-to-500";
  return "over-500";
}

export function eventCountLabel(count: number): string {
  return count === 1 ? "1 event" : `${count} events`;
}

export function weekCountLabel(count: number): string {
  if (count === 0) return "none this week";
  if (count === 1) return "1 this week";
  return `${count} this week`;
}

function dayKey(date: Date): string {
  const stamp = stampOf(date);
  return dayKeyOf(stamp.year, stamp.month, stamp.day);
}

export function isThisWeekend(iso: string, now: Date): boolean {
  const start = friday(now);
  const sunday = addDays(start.year, start.month, start.day, 2);
  const key = dayKey(new Date(iso));
  return key >= dayKeyOf(start.year, start.month, start.day) && key <= dayKeyOf(sunday.year, sunday.month, sunday.day);
}

function inThisWeek(iso: string, now: Date): boolean {
  const today = stampOf(now);
  const end = addDays(today.year, today.month, today.day, 6);
  const key = dayKey(new Date(iso));
  return key >= dayKeyOf(today.year, today.month, today.day) && key <= dayKeyOf(end.year, end.month, end.day);
}

function listedBuyerPesewas(seed: Seed): number {
  return allInPesewas(seed.pricePesewas);
}

function toEvent(seed: Seed, starts: Date): HomeEvent {
  const dayLabel = formatDay(starts);
  const timeLabel = formatTime(starts);
  return {
    id: seed.id,
    title: seed.title,
    venue: seed.venue,
    city: seed.city,
    category: seed.category,
    pricePesewas: seed.pricePesewas,
    priceLabel: formatHomePrice(listedBuyerPesewas(seed), seed.fromPrice),
    fromPrice: seed.fromPrice,
    poster: seed.poster,
    posterWidth: seed.posterWidth,
    posterHeight: seed.posterHeight,
    featured: seed.featured,
    startsAt: starts.toISOString(),
    whenLabel: `${dayLabel} · ${timeLabel}`,
    timeLabel,
    dayLabel,
    dayKey: dayKey(starts),
    href: homepageHref(seed.id),
  };
}

export function loadExampleEvents(now: Date): HomeEvent[] {
  const events: HomeEvent[] = [];
  for (const seed of SEEDS) {
    const starts = resolve(seed.schedule, now);
    if (!starts || starts.getTime() < now.getTime()) continue;
    events.push(toEvent(seed, starts));
  }
  return events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** A homepage seed, including one the homepage has already dropped because it started. */
export function seedHomeEvent(id: string, now: Date): HomeEvent | null {
  const seed = SEEDS.find((item) => item.id === id);
  if (!seed) return null;
  const starts = resolve(seed.schedule, now);
  if (!starts) return null;
  return toEvent(seed, starts);
}

function categoryName(id: CategoryId): string {
  for (const category of CATEGORIES) {
    if (category.id === id) return category.name;
  }
  throw new Error(`Unknown category ${id}`);
}

function groupComingUp(events: HomeEvent[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const item of events) {
    const last = groups[groups.length - 1];
    if (!last || last.dayKey !== item.dayKey) {
      groups.push({ dayKey: item.dayKey, label: item.dayLabel, events: [item] });
    } else {
      last.events.push(item);
    }
  }
  return groups;
}

export function projectHome(events: HomeEvent[], city: CityId, now: Date): Omit<HomeModel, "now" | "events"> & { events: HomeEvent[] } {
  const inCity = events.filter((item) => item.city === city);
  const featured = inCity.filter((item) => item.featured).slice(0, 3);
  const featuredIds = new Set(featured.map((item) => item.id));
  const rest = inCity.filter((item) => !featuredIds.has(item.id)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const weekend = rest.filter((item) => isThisWeekend(item.startsAt, now));
  const comingUp = groupComingUp(rest.filter((item) => !isThisWeekend(item.startsAt, now)));
  const categoryCounts: CategoryCount[] = CATEGORIES.map((category) => {
    const rows = inCity.filter((item) => item.category === category.id);
    return {
      id: category.id,
      name: category.name,
      count: rows.length,
      thisWeek: rows.filter((item) => inThisWeek(item.startsAt, now)).length,
    };
  });
  const cityCounts: CityCount[] = CITIES.map((name) => ({
    city: name,
    count: events.filter((item) => item.city === name).length,
  }));
  return { city, events: inCity, featured, weekend, comingUp, categoryCounts, cityCounts };
}

export function buildHome(now: Date, city: CityId = "Accra"): HomeModel {
  const events = loadExampleEvents(now);
  const projected = projectHome(events, city, now);
  return { now: now.toISOString(), ...projected, events };
}

function sameDay(iso: string, year: number, month: number, day: number): boolean {
  return dayKey(new Date(iso)) === dayKeyOf(year, month, day);
}

function matchesWhen(event: HomeEvent, when: WhenFilter, now: Date): boolean {
  if (when.kind === "any") return true;
  if (when.kind === "today") {
    const today = stampOf(now);
    return sameDay(event.startsAt, today.year, today.month, today.day);
  }
  if (when.kind === "tomorrow") {
    const today = stampOf(now);
    const next = addDays(today.year, today.month, today.day, 1);
    return sameDay(event.startsAt, next.year, next.month, next.day);
  }
  if (when.kind === "weekend") return isThisWeekend(event.startsAt, now);
  if (when.kind === "date") {
    if (!when.isoDate) return true;
    return dayKey(new Date(event.startsAt)) === when.isoDate;
  }
  return unreachable(when);
}

function matchesQuery(event: HomeEvent, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = `${event.title} ${event.venue} ${event.city} ${categoryName(event.category)}`.toLowerCase();
  return haystack.includes(needle);
}

export function eventMatches(event: HomeEvent, filters: HomeFilters, now: Date): boolean {
  if (event.city !== filters.city) return false;
  if (filters.category !== "any" && event.category !== filters.category) return false;
  if (filters.price !== "any" && priceBand(event.pricePesewas) !== filters.price) return false;
  if (!matchesWhen(event, filters.when, now)) return false;
  return matchesQuery(event, filters.query);
}

/** Keeps a featured-row index inside the list after the list shrinks. */
export function clampFeaturedIndex(index: number, length: number): number {
  if (!Number.isFinite(index) || !Number.isFinite(length) || length <= 1) return 0;
  const whole = Math.trunc(index);
  if (whole <= 0) return 0;
  return Math.min(whole, length - 1);
}

export function listCount(weekend: HomeEvent[], comingUp: DayGroup[]): number {
  return weekend.length + comingUp.reduce((sum, day) => sum + day.events.length, 0);
}

/** Featured rows are on the page, so the live total includes them. */
export function liveCount(featured: HomeEvent[], weekend: HomeEvent[], comingUp: DayGroup[]): number {
  return featured.length + listCount(weekend, comingUp);
}

/** Searches the whole city list, then keeps the first matches. */
export function searchSuggestions(events: HomeEvent[], city: CityId, query: string, limit = 6): HomeEvent[] {
  return events.filter((event) => event.city === city && matchesQuery(event, query)).slice(0, limit);
}

/** Uses the supplied groups when the city and filters are still the ones the page was built with. */
export function displayedLists(
  home: HomeModel,
  filters: HomeFilters,
): { featured: HomeEvent[]; weekend: HomeEvent[]; comingUp: DayGroup[] } {
  const now = new Date(home.now);
  const idle =
    filters.city === home.city &&
    filters.when.kind === "any" &&
    filters.category === "any" &&
    filters.price === "any" &&
    filters.query.trim() === "";
  if (idle) return { featured: home.featured, weekend: home.weekend, comingUp: home.comingUp };
  const matched = home.events.filter((event) => eventMatches(event, filters, now));
  const projected = projectHome(matched, filters.city, now);
  return { featured: projected.featured, weekend: projected.weekend, comingUp: projected.comingUp };
}
