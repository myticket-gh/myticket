import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountShell } from "@/components/account/AccountShell";
import { BlockedScreen } from "@/components/account/BlockedScreen";
import { loadAccount } from "@/lib/account/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Blocked organisers" };

export default async function BlockedPage() {
  const account = await loadAccount();
  if (account === "signin") redirect(`/auth/sign-in?returnTo=${encodeURIComponent("/account/blocked")}`);
  return (
    <AccountShell screen="bo1">
      <BlockedScreen rows={account.blocked} back="/account/settings" preview={false} />
    </AccountShell>
  );
}
