import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DiscoverShell } from "@/components/discover/DiscoverShell";
import { HostScreen } from "@/components/discover/HostScreen";
import { hostProfile } from "@/lib/discover/catalog";
import "@/styles/home.css";
import "@/styles/discover.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const host = hostProfile(slug, new Date());
  return { title: host ? host.name : "Host" };
}

export default async function HostPage({ params }: Props) {
  const { slug } = await params;
  const host = hostProfile(slug, new Date());
  if (!host) notFound();
  return (
    <DiscoverShell>
      <HostScreen host={host} preview={false} />
    </DiscoverShell>
  );
}
