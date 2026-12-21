import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountShell } from "@/components/account/AccountShell";
import { SavedScreen } from "@/components/account/SavedScreen";
import { loadAccount } from "@/lib/account/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedPage() {
  const account = await loadAccount();
  if (account === "signin") redirect(`/auth/sign-in?returnTo=${encodeURIComponent("/account/saved")}`);
  return (
    <AccountShell screen={account.saved.length === 0 ? "es2" : "a8"}>
      <SavedScreen cards={account.saved} back="/?menu=1" findHref="/" preview={false} />
    </AccountShell>
  );
}
