import { CITIES, type CityId } from "@/lib/events/home";
import { normalizeGhanaPhone } from "@/lib/checkout/phone";

/** Ghana mobile prefixes drawn on the sign-up frames (MTN, Telecel, AT Money). */
const MOBILE = /^(?:20|23|24|25|26|27|28|50|53|54|55|56|57|59)\d{7}$/;

export const PROFILE_CITIES: readonly CityId[] = CITIES;

export type AuthFrameId = "a2w" | "a3" | "a3e" | "a3v" | "a3ve" | "a4";

const FRAMES: readonly AuthFrameId[] = ["a2w", "a3", "a3e", "a3v", "a3ve", "a4"];

export function isAuthFrame(id: string): id is AuthFrameId {
  return (FRAMES as readonly string[]).includes(id);
}

/** Nine national digits, grouped 2-3-4, as on the frames: 24 412 3456. */
export function formatNationalPhone(input: string): string {
  const digits = input.replace(/\D/g, "").replace(/^233/, "").replace(/^0/, "").slice(0, 9);
  const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 9)].filter((part) => part.length > 0);
  return parts.join(" ");
}

/** +233 24 412 3456, matching the frames. */
export function formatGhanaPhone(input: string): string {
  const national = formatNationalPhone(input);
  if (!national) return "";
  return `+233 ${national}`;
}

export function ghanaMobile(input: string): string | null {
  const normalised = normalizeGhanaPhone(input);
  if (!normalised) return null;
  const national = normalised.slice(4);
  if (!MOBILE.test(national)) return null;
  return normalised;
}

export function firstName(displayName: string): string {
  const name = displayName.trim().split(/\s+/)[0] ?? "";
  return name;
}

export function profileGreeting(displayName: string): string {
  const name = firstName(displayName);
  return name ? `Almost there, ${name}` : "Almost there";
}
