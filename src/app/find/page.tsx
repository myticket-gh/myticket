import "@/styles/gate-wave5d.css";
import type { Metadata } from "next";

import { FindLive } from "@/components/auth/front-door/live";

export const metadata: Metadata = {
  title: "Find my tickets",
  description: "Get a one-time code by WhatsApp or email to open your tickets.",
};

export default function FindPage() {
  return <FindLive />;
}
