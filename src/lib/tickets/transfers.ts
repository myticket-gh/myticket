/** Ticket transfer copy and contact checks. Previews use the framed sentences. Live routes never say a message was sent. */

export const SAMPLE_REFERENCE = "k8Rz2QvX7m";
export const SAMPLE_CONTACT = "kofi.darko@gmail.com";
export const SAMPLE_FRIEND = "Kofi";
export const SAMPLE_SENDER = "Ama";
export const SAMPLE_HOLDER = "Kofi Darko";
export const SAMPLE_EVENT = "Accra Sunset Sessions";
export const SAMPLE_TIER = "General";
export const SAMPLE_WHEN = "Sat 19 Dec · 4 PM";
export const SAMPLE_CUTOFF = "Sat 19 Dec, 3 PM";
export const SAMPLE_CODE = "7190";

export type TransferFrame = "offer" | "sent" | "claim" | "code" | "used" | "cancelled" | "returned";

export type TransferModel = {
  frame: TransferFrame;
  live: boolean;
  reference: string;
  title: string;
  tier: string;
  when: string;
  contact: string;
  friend: string;
  sender: string;
  holderName: string;
  cutoff: string;
  shownCode: string;
  resendLabel: string;
  ticketHref: string;
  listHref: string;
  findHref: string;
  helpHref: string;
  error: string | null;
  claimPath: string | null;
  testCodeLabel: string | null;
};

export function sampleTransfer(frame: TransferFrame, live: boolean): TransferModel {
  const reference = SAMPLE_REFERENCE;
  return {
    frame,
    live,
    reference,
    title: SAMPLE_EVENT,
    tier: SAMPLE_TIER,
    when: SAMPLE_WHEN,
    contact: SAMPLE_CONTACT,
    friend: SAMPLE_FRIEND,
    sender: SAMPLE_SENDER,
    holderName: SAMPLE_HOLDER,
    cutoff: SAMPLE_CUTOFF,
    shownCode: frame === "code" && !live ? SAMPLE_CODE : frame === "code" ? "" : SAMPLE_CODE,
    resendLabel: "Resend in 0:38",
    ticketHref: live ? `/c/${reference}/ticket` : "/preview/g1/s07",
    listHref: live ? "/tickets" : "/preview/g1/t5",
    findHref: "/search",
    helpHref: "/help",
    error: null,
    claimPath: null,
    testCodeLabel: null,
  };
}

export function friendFirstName(contact: string): string {
  const trimmed = contact.trim();
  const local = trimmed.split("@")[0] ?? "";
  const word = (trimmed.includes("@") ? local.split(".")[0] : trimmed.split(/\s+/)[0]) ?? "";
  const clean = word.replace(/[^A-Za-z'-]/g, "");
  if (!clean) return "Your friend";
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

/** Email, or a phone with at least 9 digits. Empty string when it is neither. */
export function parseTransferContact(raw: string): { email: string | null; phone: string | null } | null {
  const contact = raw.trim().toLowerCase();
  if (!contact || contact.length > 200) return null;
  if (contact.includes("@")) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) return null;
    return { email: contact, phone: null };
  }
  const digits = contact.replace(/\D/g, "");
  const phone = digits.length >= 9 ? digits.slice(-9) : "";
  if (!phone) return null;
  return { email: null, phone };
}

export function sentBody(model: TransferModel): string {
  if (model.live) {
    return `The claim link for ${model.contact} is ready on this page. Email and WhatsApp were not sent.`;
  }
  return `We emailed ${model.contact} a link to claim it.`;
}

export function claimCodeBody(model: TransferModel): string {
  if (model.live) {
    return `A 6-digit code is required to claim this ticket. Email and WhatsApp are not connected, so no code was sent to ${model.contact}.`;
  }
  return `We sent a 6-digit code to ${model.contact} to confirm the ticket is yours.`;
}

export function claimIntro(model: TransferModel): string {
  if (model.live) {
    return "We'll ask for a 6-digit code to confirm it's you. No account needed. Email and WhatsApp are not connected, so the code is not sent.";
  }
  return "We'll email a 6-digit code to confirm it's you. No account needed.";
}
