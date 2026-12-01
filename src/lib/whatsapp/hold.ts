import { enqueueNotice } from "./outbox";
import { queueRemoteHoldWarnings } from "./remote";
import { readSessions, writeSession } from "./session";
import { WHATSAPP_TEMPLATES } from "./templates";

/** D-77. Warn once when the hold has two minutes or less left, and has not already expired. */
export function holdEndingCopy(expiresAt: string | undefined, now: number, warned: boolean): string | null {
  if (!expiresAt || warned) return null;
  const left = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(left) || left <= 0 || left > 2 * 60 * 1000) return null;
  return "About 2 minutes left on this hold. Reply PAY to keep the tickets.";
}

export async function queueHoldWarnings(now = Date.now()) {
  if (await queueRemoteHoldWarnings(now)) return;
  for (const session of readSessions()) {
    if (!["review", "network", "wait"].includes(session.step)) continue;
    const text = holdEndingCopy(session.expiresAt, now, Boolean(session.holdWarned));
    if (!text) continue;
    writeSession({ ...session, holdWarned: true });
    await enqueueNotice({ to: session.phone, body: text, template: WHATSAPP_TEMPLATES.holdEnding });
  }
}
