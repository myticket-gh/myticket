import type { Metadata } from "next";

import { GateScreen } from "@/components/public-info/screens";

export const metadata: Metadata = {
  title: "Gate scanner",
  description: "Scan tickets with any phone. No app to install, and it works with no internet at the gate.",
};

export default function GateScannerPage() {
  return <GateScreen />;
}
