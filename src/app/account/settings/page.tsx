import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountShell } from "@/components/account/AccountShell";
import { SettingsScreen } from "@/components/account/SettingsScreen";
import { liveHrefs } from "@/lib/account/hrefs";
import { loadAccount } from "@/lib/account/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Settings" };

type Search = { appearance?: string | string[]; logout?: string | string[] };

function on(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) === "1";
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const account = await loadAccount();
  const query = await searchParams;
  const back = "/?menu=1";
  if (account === "signin") redirect(`/auth/sign-in?returnTo=${encodeURIComponent("/account/settings")}`);
  return (
    <AccountShell screen="a9">
      <SettingsScreen
        person={account.person}
        hrefs={liveHrefs}
        back={back}
        preview={false}
        appearanceOpen={on(query.appearance)}
        logoutOpen={on(query.logout)}
      />
    </AccountShell>
  );
}
