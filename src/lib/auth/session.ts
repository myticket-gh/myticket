import { createClient } from "@/lib/supabase/server";

export type BuyerSession = {
  name: string;
  email: string;
  phone: string;
  provider: "google" | "email" | "none";
};

const EMPTY: BuyerSession = { name: "", email: "", phone: "", provider: "none" };

/** Signed-in buyer profile, or an empty session when auth is not configured. */
export async function loadBuyerSession(): Promise<BuyerSession> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return EMPTY;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return EMPTY;
    const provider = user.app_metadata?.provider === "google" ? "google" : "email";
    const { data: profile } = await supabase.from("profiles").select("display_name, phone").eq("user_id", user.id).maybeSingle();
    const row = profile as { display_name?: string | null; phone?: string | null } | null;
    return {
      name: row?.display_name ?? "",
      email: user.email ?? "",
      phone: row?.phone ?? "",
      provider,
    };
  } catch {
    return EMPTY;
  }
}
