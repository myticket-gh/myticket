import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountShell } from "@/components/account/AccountShell";
import { FeedbackScreen } from "@/components/account/FeedbackScreen";
import { loadAccount } from "@/lib/account/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Send feedback" };

export default async function FeedbackPage() {
  const account = await loadAccount();
  if (account === "signin") redirect(`/auth/sign-in?returnTo=${encodeURIComponent("/account/feedback")}`);
  return (
    <AccountShell screen="fb1">
      <FeedbackScreen message="" back="/account/settings" preview={false} />
    </AccountShell>
  );
}
