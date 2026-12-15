import { notFound, redirect } from "next/navigation";

import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { createClient } from "@/lib/supabase/server";

export default async function ShortLinkPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = code.trim().toLowerCase();
  if (isLocalPreview()) {
    const event = memoryStore()
      .listMine()
      .find((item) => item.slug === clean || item.id === clean);
    if (!event) notFound();
    redirect(`/e/${event.slug}`);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resolve_share_code", { p_code: clean });
  if (error || !data || typeof data !== "object") notFound();
  const row = data as { slug?: string; visibility?: string; private_key?: string | null };
  if (!row.slug) notFound();
  if (row.visibility === "private" && row.private_key) redirect(`/e/${row.slug}?k=${row.private_key}`);
  redirect(`/e/${row.slug}`);
}
