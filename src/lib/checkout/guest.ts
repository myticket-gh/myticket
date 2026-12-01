import { normalizeGhanaPhone } from "./phone";

export function validTicketName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= 60 && /[a-z0-9]/i.test(trimmed);
}

export function validEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function guestPhone(input: string): string | null {
  return normalizeGhanaPhone(input);
}
