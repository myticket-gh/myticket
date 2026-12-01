export type WaStep = "consent" | "pick" | "date" | "tier" | "qty" | "name" | "review" | "network" | "wait" | "done";

export type WaSession = {
  phone: string;
  optedIn: boolean;
  stopped: boolean;
  step: WaStep;
  pendingCode?: string;
  eventId?: string;
  eventTitle?: string;
  tierId?: string;
  quantity?: number;
  name?: string;
  orderId?: string;
  reference?: string;
  momoPhone?: string;
  posterUrl?: string;
  expiresAt?: string;
  holdWarned?: boolean;
  dateId?: string;
};

type Bag = { sessions: Map<string, WaSession>; inbox: Set<string> };

function bag(): Bag {
  const g = globalThis as typeof globalThis & { __myticketWa?: Bag };
  if (!g.__myticketWa) g.__myticketWa = { sessions: new Map(), inbox: new Set() };
  return g.__myticketWa;
}

export function resetWhatsappSessions() {
  bag().sessions.clear();
  bag().inbox.clear();
}

export function readSessions(): WaSession[] {
  return [...bag().sessions.values()];
}

export function writeSession(session: WaSession) {
  bag().sessions.set(session.phone, session);
}

/** Returns replay when this WhatsApp message id was already accepted. */
export function rememberInbox(messageId: string): "new" | "replay" {
  const seen = bag().inbox;
  if (seen.has(messageId)) return "replay";
  seen.add(messageId);
  return "new";
}

/** Drops a message id so a failed turn can be retried. A successful turn keeps it. */
export function forgetInbox(messageId: string) {
  bag().inbox.delete(messageId);
}
