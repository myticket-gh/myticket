import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const form = await request.formData();
  const token = String(form.get("token") ?? "").trim();
  const network = String(form.get("network") ?? "");
  const phone = String(form.get("phone") ?? "");
  const name = String(form.get("account_name") ?? "");
  if (!/^[0-9a-f]{32}$/.test(token)) redirect("/refund-details/invalid?step=details");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_refund_details", {
    p_token: token,
    p_network: network,
    p_phone: phone,
    p_account_name: name,
  });
  const result =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as { ok?: boolean; error?: string })
      : null;
  if (!error && result?.ok === true) redirect(`/refund-details/${token}?step=details&done=saved`);
  const code = result?.error && /^[a-z_]+$/.test(result.error) ? result.error : "failed";
  redirect(`/refund-details/${token}?step=details&error=${code}`);
}
