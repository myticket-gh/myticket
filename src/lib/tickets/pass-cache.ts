import type { PassPayload } from "@/lib/tickets/pass";
import { readTicketPayment } from "@/lib/tickets/stored-payment";

import type { CachedPassRef } from "./pass-ui";

export type CachedPass = PassPayload & { offsetMs: number };

const PREFIX = "myticket-pass:";

export function passStorageKey(reference?: string, token?: string): string {
  return `${PREFIX}${reference ?? token ?? "example"}`;
}

export function readPassCache(key: string): CachedPass | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPass;
    if (!parsed?.tickets?.length || typeof parsed.offsetMs !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writePassCache(key: string, pass: CachedPass) {
  const reference = key.startsWith(PREFIX) ? key.slice(PREFIX.length) : "";
  const payment = reference ? readTicketPayment(reference) : null;
  localStorage.setItem(key, JSON.stringify(payment ? { ...pass, payment } : pass));
}

export function readCachedPassRefs(): CachedPassRef[] {
  const found: CachedPassRef[] = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(PREFIX)) continue;
      const pass = readPassCache(key);
      if (!pass) continue;
      found.push({
        reference: pass.reference,
        tickets: pass.tickets.length,
        token: pass.tickets.length === 1 ? (pass.tickets[0]?.token ?? null) : null,
      });
    }
  } catch {
    return [];
  }
  return found;
}
