"use server";

import { ghanaMobile } from "@/lib/auth/profile";
import { getAuthenticatedUser } from "@/lib/supabase/auth-user";
import { createClient, hasAuthCookie } from "@/lib/supabase/server";

export type StepAction = "change_email" | "add_passkey" | "set_password" | "remove_sign_in" | "delete_account";

const ACTIONS: readonly StepAction[] = ["change_email", "add_passkey", "set_password", "remove_sign_in", "delete_account"];

export type SecurityCall =
  | {
      ok: true;
      delivery?: string;
      phone?: string;
      email?: string;
      ready?: boolean;
      payoutsPaused?: number;
      connected?: boolean;
    }
  | { ok: false; error: string; triesLeft?: number; message?: string };

type RpcRow = {
  ok?: boolean;
  error?: string;
  message?: string;
  tries_left?: number;
  delivery?: string;
  phone?: string;
  email?: string;
  ready?: boolean;
  payouts_paused?: number;
};

function fromRpc(data: unknown): SecurityCall {
  if (!data || typeof data !== "object") return { ok: false, error: "save" };
  const row = data as RpcRow;
  if (row.ok) {
    return {
      ok: true,
      delivery: row.delivery,
      phone: row.phone,
      email: row.email,
      ready: row.ready,
      payoutsPaused: row.payouts_paused,
    };
  }
  return { ok: false, error: row.error ?? "save", triesLeft: row.tries_left, message: row.message };
}

async function db() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  return createClient();
}

function isStepAction(value: string): value is StepAction {
  return (ACTIONS as readonly string[]).includes(value);
}

export type AccountWhoami =
  | { signedIn: false; unconfigured?: boolean; transientError?: boolean }
  | { signedIn: true; email: string; phone: string; name: string };

export async function accountWhoami(): Promise<AccountWhoami> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { signedIn: false, unconfigured: true };
  }
  if (!(await hasAuthCookie())) {
    return { signedIn: false };
  }
  try {
    const supabase = await db();
    if (!supabase) return { signedIn: false, unconfigured: true };
    const auth = await getAuthenticatedUser(supabase);
    if (auth.transientError) return { signedIn: false, transientError: true };
    if (!auth.user) return { signedIn: false };
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name, phone")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    return {
      signedIn: true,
      email: auth.user.email ?? "",
      phone: profile?.phone ?? "",
      name: profile?.display_name ?? "",
    };
  } catch {
    return { signedIn: false };
  }
}

export async function startStepUp(action: string): Promise<SecurityCall> {
  if (!isStepAction(action)) return { ok: false, error: "bad_action" };
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("account_stepup_start", { p_action: action });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function verifyStepUp(action: string, code: string): Promise<SecurityCall> {
  if (!isStepAction(action)) return { ok: false, error: "bad_action" };
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("account_stepup_verify", { p_action: action, p_code: code });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function startPhoneChange(phone: string): Promise<SecurityCall> {
  const normalised = ghanaMobile(phone);
  if (!normalised) return { ok: false, error: "bad_phone" };
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("phone_change_start", { p_phone: normalised });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function verifyPhoneWhatsapp(code: string): Promise<SecurityCall> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("phone_change_verify_whatsapp", { p_code: code });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function verifyPhoneEmail(code: string): Promise<SecurityCall> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("phone_change_verify_email", { p_code: code });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function startEmailChange(email: string): Promise<SecurityCall> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("email_change_start", { p_email: email });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function verifyEmailChange(code: string): Promise<SecurityCall> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("email_change_verify", { p_code: code });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function undoEmailChange(token: string): Promise<SecurityCall> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const { data, error } = await supabase.rpc("email_change_undo", { p_token: token });
  if (error) return { ok: false, error: "save" };
  return fromRpc(data);
}

export async function deleteThisAccount(confirm: string): Promise<SecurityCall> {
  try {
    const supabase = await db();
    if (!supabase) return { ok: false, error: "unconfigured" };
    const { data, error } = await supabase.rpc("delete_account", { p_confirm: confirm });
    if (error) return { ok: false, error: "save" };
    return fromRpc(data);
  } catch {
    return { ok: false, error: "save" };
  }
}

export async function saveAccountPassword(password: string, again: string): Promise<SecurityCall> {
  if (password.length < 10) return { ok: false, error: "password_short" };
  if (password !== again) return { ok: false, error: "password_mismatch" };
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const ready = await supabase.rpc("account_stepup_ready", { p_action: "set_password" });
  if (ready.error) return { ok: false, error: "save" };
  const readyRow = fromRpc(ready.data);
  if (!readyRow.ok || !readyRow.ready) return { ok: false, error: "step_up_required" };
  const updated = await supabase.auth.updateUser({ password });
  if (updated.error) return { ok: false, error: "auth" };
  const spent = await supabase.rpc("account_consume_stepup", { p_action: "set_password" });
  if (spent.error) return { ok: false, error: "save" };
  return fromRpc(spent.data);
}

type IdentityRow = { identity_id: string; provider: string };

export async function googleSignInStatus(): Promise<SecurityCall> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const auth = supabase.auth as typeof supabase.auth & {
    getUserIdentities?: () => Promise<{ data: { identities: IdentityRow[] } | null; error: { message: string } | null }>;
  };
  if (!auth.getUserIdentities) return { ok: false, error: "unlink_unavailable" };
  const listed = await auth.getUserIdentities();
  if (listed.error) return { ok: false, error: "save" };
  const connected = (listed.data?.identities ?? []).some((row) => row.provider === "google");
  return { ok: true, connected };
}

export async function unlinkGoogleSignIn(): Promise<SecurityCall> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "unconfigured" };
  const ready = await supabase.rpc("account_stepup_ready", { p_action: "remove_sign_in" });
  if (ready.error) return { ok: false, error: "save" };
  const readyRow = fromRpc(ready.data);
  if (!readyRow.ok || !readyRow.ready) return { ok: false, error: "step_up_required" };

  const auth = supabase.auth as typeof supabase.auth & {
    getUserIdentities?: () => Promise<{ data: { identities: IdentityRow[] } | null; error: { message: string } | null }>;
    unlinkIdentity?: (identity: IdentityRow) => Promise<{ error: { message: string } | null }>;
  };
  if (!auth.getUserIdentities || !auth.unlinkIdentity) return { ok: false, error: "unlink_unavailable" };
  const listed = await auth.getUserIdentities();
  if (listed.error) return { ok: false, error: "save" };
  const google = (listed.data?.identities ?? []).find((row) => row.provider === "google");
  if (!google) return { ok: false, error: "no_google" };
  const removed = await auth.unlinkIdentity(google);
  if (removed.error) return { ok: false, error: "unlink_unavailable" };
  const spent = await supabase.rpc("account_consume_stepup", { p_action: "remove_sign_in" });
  if (spent.error) return { ok: false, error: "save" };
  return fromRpc(spent.data);
}
