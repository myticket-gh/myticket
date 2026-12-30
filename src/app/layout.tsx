import type { Metadata, Viewport } from "next";
import "./globals.css";

import { AnalyticsProvider } from "@/components/consent/AnalyticsProvider";
import { ConsentBanner } from "@/components/consent/ConsentBanner";
import { DocumentTitleGuard } from "@/components/shell/DocumentTitleGuard";
import { PublicNavigation } from "@/components/shell/PublicNavigation";
import { appearanceBootScript } from "@/lib/ui/appearance";

export const metadata: Metadata = {
  title: "My Ticket",
  description: "Ghana-first event ticketing",
  metadataBase: new URL("https://myticket.gh"),
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "My Ticket", statusBarStyle: "default" },
  icons: { apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F8F8" },
    { media: "(prefers-color-scheme: dark)", color: "#151515" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceBootScript }} />
      </head>
      <body>
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <DocumentTitleGuard />
        <PublicNavigation />
        <AnalyticsProvider>
          <div id="content">{children}</div>
          <ConsentBanner />
        </AnalyticsProvider>
      </body>
    </html>
  );
}