import type { Appearance } from "@/lib/ui/appearance";

import type { BlockedRow, MenuModel, SavedCard, SettingsPerson } from "./model";

export const samplePerson = {
  name: "Ama Mensah",
  email: "ama.mensah@gmail.com",
  phone: "+233 24 412 3456",
} as const;

export const sampleMenu: MenuModel = {
  name: samplePerson.name,
  email: samplePerson.email,
  phone: samplePerson.phone,
  upcomingLabel: "2 upcoming",
  savedCount: "4",
};

export const sampleSettings: SettingsPerson = {
  name: samplePerson.name,
  email: samplePerson.email,
  phone: samplePerson.phone,
  organiser: true,
  appearance: "system" satisfies Appearance,
  systemNow: "Light",
  emailReminders: true,
  whatsappReminders: true,
  dailySalesEmail: true,
  blockedCount: 0,
  googleConnected: true,
  passkeyName: "Ama's iPhone",
  passkeyOn: true,
  whatsappMasked: "+233 24 ••• 3456",
  passwordLabel: "Set one",
};

const saved: SavedCard[] = [
  {
    id: "sunset",
    slug: "accra-sunset-sessions",
    href: "/e/accra-sunset-sessions",
    title: "Accra Sunset Sessions",
    dateLabel: "SAT 19 DEC",
    place: "Skybar 25 · Accra",
    priceLabel: "GH¢ 271.80",
    soldOut: false,
    poster: { kind: "mark", mark: "sunset" },
  },
  {
    id: "kumasi",
    slug: "kumasi-highlife-night",
    href: "/e/kumasi-highlife-night",
    title: "Kumasi Highlife Night",
    dateLabel: "SAT 12 DEC",
    place: "Cultural Centre · Kumasi",
    priceLabel: "GH¢ 55.58",
    soldOut: false,
    poster: { kind: "mark", mark: "kumasi" },
  },
  {
    id: "beach",
    slug: "takoradi-beach-jam",
    href: "/e/takoradi-beach-jam",
    title: "Takoradi Beach Jam",
    dateLabel: "SAT 19 DEC",
    place: "Harbour View · Takoradi",
    priceLabel: "GH¢ 88.02",
    soldOut: false,
    poster: { kind: "mark", mark: "beach" },
  },
  {
    id: "jam",
    slug: "boxing-day-jam",
    href: "/e/boxing-day-jam",
    title: "Boxing Day Jam",
    dateLabel: "SAT 26 DEC",
    place: "Polo Beach Club · Accra",
    priceLabel: null,
    soldOut: true,
    poster: { kind: "mark", mark: "jam" },
  },
];

export function sampleSaved(empty: boolean): SavedCard[] {
  return empty ? [] : saved;
}

export const sampleBlocked: BlockedRow[] = [
  {
    id: "party-kings",
    name: "Party Kings GH",
    initial: "P",
    detail: "Blocked 12 Nov from a report",
  },
];

export const feedbackSample = "Let me pick seats for comedy shows.";
