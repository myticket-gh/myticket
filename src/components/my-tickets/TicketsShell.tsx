import type { ReactNode } from "react";

import { EventShell } from "@/components/event/EventShell";
import "@/styles/home.css";
import "@/styles/my-tickets.css";

export function TicketsShell({
  children,
  screen,
  cancel = false,
}: {
  children: ReactNode;
  screen: string;
  cancel?: boolean;
}) {
  return (
    <EventShell>
      <main className={cancel ? "mtk-page mtk-cancel" : "mtk-page"} data-buyer-screen={screen}>
        {children}
      </main>
    </EventShell>
  );
}
