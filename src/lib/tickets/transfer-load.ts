import { isLocalPreview } from "@/lib/checkout/memory";
import { createClient } from "@/lib/supabase/server";

import { formatDetailWhen } from "./my-tickets";
import { friendFirstName, sampleTransfer, type TransferFrame, type TransferModel } from "./transfers";

const ERRORS: Record<string, string> = {
  own_contact: "Use your friend's email or phone, not your own.",
  too_late: "Transfers have closed for this event.",
  pending: "This ticket already has a transfer waiting.",
  not_holder: "Only the current holder can transfer this ticket.",
  contact: "Enter an email or a phone number.",
  missing: "That ticket could not be found.",
  ticket_already_used: "This ticket was already used at the gate.",
  ticket_not_transferable: "This ticket can't be transferred.",
  sign_in: "Sign in to transfer a ticket.",
  unavailable: "This claim link has been used.",
  wrong_code: "That code is not right.",
  locked: "Too many tries. Ask the sender to transfer it again.",
  not_sent: "No code was sent. Email and WhatsApp are not connected.",
};

export function transferError(code: string | undefined): string | null {
  if (!code) return null;
  return ERRORS[code] ?? "That didn't work. Try again.";
}

function cutoffFrom(iso: string | null): string {
  if (!iso) return "";
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "";
  return formatDetailWhen(new Date(when.getTime() - 60 * 60 * 1000).toISOString());
}

function asRecord(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  return data as Record<string, unknown>;
}

export async function loadTransfer(reference: string, frame: TransferFrame, error: string | undefined): Promise<TransferModel | "signin"> {
  if (isLocalPreview()) {
    return { ...sampleTransfer(frame, true), reference, error: transferError(error) };
  }
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return "signin";
  const { data } = await supabase.rpc("ticket_transfer_for_reference", { p_reference: reference });
  const row = asRecord(data);
  if (!row || row.ok !== true) return { ...sampleTransfer(frame, true), reference, title: "Ticket", error: transferError(String(row?.error ?? "missing")) };
  const starts = typeof row.starts_at === "string" ? row.starts_at : null;
  return {
    ...sampleTransfer(frame, true),
    reference,
    title: String(row.title ?? "Event"),
    tier: String(row.tier ?? "General"),
    when: starts ? formatDetailWhen(starts) : "",
    cutoff: cutoffFrom(starts),
    contact: "",
    friend: "Your friend",
    error: transferError(error),
    claimPath: null,
  };
}

export async function loadClaim(token: string, frame: TransferFrame, error: string | undefined): Promise<TransferModel> {
  if (isLocalPreview() || token === "preview") {
    return { ...sampleTransfer(frame, true), reference: token, error: transferError(error) };
  }
  const supabase = await createClient();
  const { data } = await supabase.rpc("claim_transfer_lookup", { p_token: token });
  const row = asRecord(data);
  if (!row || row.ok !== true || row.state === "used") {
    const used = sampleTransfer("used", true);
    return {
      ...used,
      reference: token,
      friend: friendFirstName(String(row?.recipient_name ?? used.friend)),
      sender: String(row?.sender_name ?? used.sender),
      error: transferError(error),
    };
  }
  const starts = typeof row.starts_at === "string" ? row.starts_at : null;
  const contact = String(row.contact ?? "");
  return {
    ...sampleTransfer(frame, true),
    reference: token,
    title: String(row.title ?? "Event"),
    tier: String(row.tier ?? "General"),
    when: starts ? formatDetailWhen(starts) : "",
    cutoff: cutoffFrom(starts),
    contact,
    friend: friendFirstName(String(row.recipient_name ?? contact)),
    sender: String(row.sender_name ?? "Someone"),
    holderName: String(row.recipient_name ?? ""),
    error: transferError(error),
    shownCode: "",
  };
}
