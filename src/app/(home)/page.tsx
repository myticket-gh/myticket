import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";

import { AccountMenu } from "@/components/account/AccountMenu";
import { LoggedOutToast } from "@/components/account/LoggedOutToast";
import { HomeScreen } from "@/components/home/HomeScreen";
import { HomeOffline } from "@/components/discover/OfflineBanner";
import { liveHrefs } from "@/lib/account/hrefs";
import { loadAccount } from "@/lib/account/load";
import { buildHome, type CityId } from "@/lib/events/home";
import { cityFromUrl } from "@/lib/nav/public-links";
import "@/styles/home.css";
import "@/styles/discover.css";

export const dynamic = "force-dynamic";

type Search = {
  city?: string | string[];
  offline?: string | string[];
  menu?: string | string[];
  loggedOut?: string | string[];
};

function flag(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) === "1";
}

function requestedCity(value: string | string[] | undefined): CityId | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return cityFromUrl(raw ? `?city=${encodeURIComponent(raw)}` : "") ?? undefined;
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const city = requestedCity((await searchParams).city) ?? "Accra";
  return { title: `What’s on in ${city}` };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F8F8" },
    { media: "(prefers-color-scheme: dark)", color: "#151515" },
  ],
};

export default async function HomePage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const city = requestedCity(params.city);
  const offline = flag(params.offline);
  const home = buildHome(new Date(), city);
  const account = await loadAccount();
  const signedIn = account !== "signin";
  const accountName = signedIn ? account.menu.name : "";
  if (flag(params.menu)) {
    if (account === "signin") redirect(`/auth/sign-in?returnTo=${encodeURIComponent("/?menu=1")}`);
    return (
      <>
        <HomeOffline forced={offline} />
        <HomeScreen home={home} signedIn accountName={account.menu.name} />
        <AccountMenu model={account.menu} hrefs={liveHrefs} closeHref="/" />
      </>
    );
  }
  return (
    <>
      <HomeOffline forced={offline} />
      <HomeScreen home={home} signedIn={signedIn} accountName={accountName} />
      {flag(params.loggedOut) ? <LoggedOutToast /> : null}
    </>
  );
}
