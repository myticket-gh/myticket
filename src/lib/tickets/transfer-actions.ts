"use server";

import { redirect } from "next/navigation";

import { isLocalPreview } from "@/lib/checkout/memory";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { transferTestCodesEnabled } from "@/lib/tickets/transfer-test-codes";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function codeFrom(form: FormData): string {
  return [0, 1, 2, 3, 4, 5].map((index) => text(form, `d${index}`).replace(/\D/g, "").slice(-1)).join("");
}

export async function confirmTransfer(form: FormData): Promise<void> {
  const reference = text(form, "reference");
  const contact = text(form, "contact");
  const back = `/tickets/${encodeURIComponent(reference)}/transfer`;
  if (isLocalPreview()) redirect(`${back}/sent`);
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect(`/auth/sign-in?returnTo=${encodeURIComponent(back)}`);
  const view = await supabase.rpc("ticket_transfer_for_reference", { p_reference: reference });
  const ticketId = readField(view.data, "ticket_id");
  if (!ticketId) redirect(`${back}?error=missing`);
  const offered = await supabase.rpc("transfer_ticket", { p_ticket_id: ticketId, p_contact: contact });
  const token = readField(offered.data, "token");
  const error = readField(offered.data, "error");
  if (!token) redirect(`${back}?error=${encodeURIComponent(error || "failed")}`);
  redirect(`${back}/sent?token=${encodeURIComponent(token)}`);
}

export async function cancelTransfer(form: FormData): Promise<void> {
  const reference = text(form, "reference");
  const back = `/tickets/${encodeURIComponent(reference)}/transfer`;
  if (isLocalPreview()) redirect(`${back}/cancelled`);
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect(`/auth/sign-in?returnTo=${encodeURIComponent(`${back}/sent`)}`);
  const view = await supabase.rpc("ticket_transfer_for_reference", { p_reference: reference });
  const transferId = readField(view.data, "transfer_id");
  if (!transferId) redirect(`${back}/sent?error=missing`);
  const cancelled = await supabase.rpc("cancel_transfer", { p_transfer_id: transferId });
  const error = readField(cancelled.data, "error");
  if (readField(cancelled.data, "ok") !== "true" && error) redirect(`${back}/sent?error=${encodeURIComponent(error)}`);
  redirect(`${back}/cancelled`);
}

export async function verifyClaim(form: FormData): Promise<void> {
  const token = text(form, "token");
  const step = text(form, "step");
  const holder = text(form, "holder");
  if (step === "start") {
    if (isLocalPreview()) redirect(`/claim/${encodeURIComponent(token)}/code`);
    const reveal = transferTestCodesEnabled();
    const service = reveal ? createServiceClient() : null;
    const supabase = service ?? (await createClient());
    const started = service
      ? await supabase.rpc("claim_transfer_start", { p_token: token, p_reveal: true })
      : await supabase.rpc("claim_transfer_start", { p_token: token });
    const testCode = service ? readField(started.data, "test_code") : "";
    const codeQuery = /^\d{6}$/.test(testCode) ? `&code=${encodeURIComponent(testCode)}` : "";
    redirect(`/claim/${encodeURIComponent(token)}/code?name=${encodeURIComponent(holder)}${codeQuery}`);
  }
  const code = codeFrom(form);
  const again = `/claim/${encodeURIComponent(token)}/code?name=${encodeURIComponent(holder)}`;
  if (isLocalPreview()) redirect(`${again}&error=not_sent`);
  const supabase = await createClient();
  const verified = await supabase.rpc("claim_transfer_verify", {
    p_token: token,
    p_code: code,
    p_holder_name: holder,
  });
  const error = readField(verified.data, "error");
  if (readField(verified.data, "ok") === "true") redirect(`/tickets?claimed=1`);
  redirect(`${again}&error=${encodeURIComponent(error || "unavailable")}`);
}

function readField(data: unknown, key: string): string {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "";
  const value = (data as Record<string, unknown>)[key];
  if (value === true) return "true";
  if (typeof value === "string") return value;
  return "";
}
