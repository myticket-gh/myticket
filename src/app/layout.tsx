import type { Metadata, Viewport } from "next";
import "./globals.css";

import { AnalyticsProvider } from "@/components/consent/AnalyticsProvider";
import { ConsentBanner } from "@/components/consent/ConsentBanner";

export const metadata: Metadata = {
  title: "My Ticket",
  description: "Ghana-first event ticketing",
  metadataBase: new URL("https://myticket.gh"),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F7F2EA",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AnalyticsProvider>
          {children}
          <ConsentBanner />
        </AnalyticsProvider>
      </body>
    </html>
  );
}