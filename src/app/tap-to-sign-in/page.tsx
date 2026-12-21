import type { Metadata } from "next";

import { TapLinkLive } from "@/components/auth/front-door/live";

export const metadata: Metadata = {
  referrer: "no-referrer",
  title: "Sign in on this browser · My Ticket",
};

export default function TapToSignInPage() {
  return <TapLinkLive />;
}
