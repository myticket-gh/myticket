import type { ReactNode } from "react";

import { EventShell } from "@/components/event/EventShell";
import "@/styles/home.css";
import "@/styles/my-tickets.css";

export function TicketsShell({
  children,
  screen,
  cancel = false,
  preview = false,
}: {
  children: ReactNode;
  screen: string;
  cancel?: boolean;
  preview?: boolean;
}) {
  return (
    <EventShell>
      <main className={cancel ? "mtk-page mtk-cancel" : "mtk-page"} data-buyer-screen={screen} data-preview={preview ? "true" : undefined}>
        {children}
      </main>
    </EventShell>
  );
}
