import type { GatePack } from "./pack";

export type MemoryStaffLink = {
  id: string;
  eventId: string;
  label: string;
  token: string;
  code: string;
  revoked: boolean;
  unlockGeneration: number;
  lockedUntil: number | null;
};

type MemoryBag = {
  links: MemoryStaffLink[];
  admitted: Record<string, number>;
  seen: string[];
};

function bag(): MemoryBag {
  const g = globalThis as typeof globalThis & { __myticketGate?: MemoryBag };
  if (!g.__myticketGate) g.__myticketGate = { links: [], admitted: {}, seen: [] };
  return g.__myticketGate;
}

export function resetGateMemory() {
  const current = bag();
  current.links = [];
  current.admitted = {};
  current.seen = [];
}

export function rememberStaffLink(link: MemoryStaffLink) {
  bag().links.push(link);
}

export function staffLinks(eventId: string): MemoryStaffLink[] {
  return bag().links.filter((link) => link.eventId === eventId);
}

export function checkedInCount(eventId: string): number {
  return bag().admitted[eventId] ?? 0;
}

export function rememberAdmission(eventId: string, clientScanId: string) {
  const current = bag();
  const key = `${eventId}:${clientScanId}`;
  if (current.seen.includes(key)) return;
  current.seen.push(key);
  current.admitted[eventId] = (current.admitted[eventId] ?? 0) + 1;
}

export function revokeStaffLink(eventId: string, id: string) {
  const link = bag().links.find((item) => item.eventId === eventId && item.id === id);
  if (link) link.revoked = true;
}

export function unlockStaffLink(eventId: string, id: string) {
  const link = bag().links.find((item) => item.eventId === eventId && item.id === id);
  if (!link) return;
  link.unlockGeneration += 1;
  link.lockedUntil = null;
}

export function examplePack(ticket: GatePack["tickets"][number], title: string, endsAt: string): GatePack {
  return { eventId: "e-highlife", title, endsAt, tickets: [ticket] };
}
