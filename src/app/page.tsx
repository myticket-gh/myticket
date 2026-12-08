import type { Metadata, Viewport } from "next";

import { HomeScreen } from "@/components/home/HomeScreen";
import { buildHome } from "@/lib/events/home";
import "@/styles/home.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "What’s on in Accra",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F7F7" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
};

export default function HomePage() {
  return <HomeScreen home={buildHome(new Date())} signedIn={false} />;
}
