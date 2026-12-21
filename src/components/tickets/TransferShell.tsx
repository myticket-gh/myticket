import type { ReactNode } from "react";

import { EventShell } from "@/components/event/EventShell";
import "@/styles/home.css";
import "@/styles/transfers.css";

export function TransferShell({ children }: { children: ReactNode }) {
  return <EventShell>{children}</EventShell>;
}
