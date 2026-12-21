import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountShell } from "@/components/account/AccountShell";
import { NameScreen } from "@/components/account/NameScreen";
import { loadAccount } from "@/lib/account/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Account" };

export default async function NamePage() {
  const account = await loadAccount();
  if (account === "signin") redirect(`/auth/sign-in?returnTo=${encodeURIComponent("/account/name")}`);
  return (
    <AccountShell screen="nm1">
      <NameScreen name={account.person.name} back="/account/settings" preview={false} />
    </AccountShell>
  );
}
