import { MyTicketsScreen } from "@/components/my-tickets/MyTicketsScreen";
import { TicketsShell } from "@/components/my-tickets/TicketsShell";
import { sampleTransferredList } from "@/lib/tickets/my-tickets";
import { sampleTransfer, type TransferFrame } from "@/lib/tickets/transfers";

import { TransferScreen } from "./TransferScreen";
import { TransferShell } from "./TransferShell";

const FRAMES: Record<string, TransferFrame> = {
  t1: "offer",
  "t1-dt": "offer",
  t2: "offer",
  "t2-dt": "offer",
  t3: "sent",
  "t3-dt": "sent",
  t4: "claim",
  "t4-dt": "claim",
  t4b: "code",
  "t4b-dt": "code",
  cx3: "used",
  "cx3-dt": "used",
  t6: "cancelled",
  "t6-dt": "cancelled",
  t7: "returned",
  "t7-dt": "returned",
};

export function transferPreviewId(state: string): string | null {
  if (state === "t5" || state === "t5-dt" || state in FRAMES) return state;
  return null;
}

export function TransferPreview({ id }: { id: string }) {
  if (id === "t5" || id === "t5-dt") {
    return (
      <TicketsShell screen="t5" preview>
        <MyTicketsScreen {...sampleTransferredList(true)} />
      </TicketsShell>
    );
  }
  const frame = FRAMES[id];
  if (!frame) return null;
  return (
    <TransferShell>
      <TransferScreen model={{ ...sampleTransfer(frame, false), frame }} confirm={frame === "offer" && (id === "t2" || id === "t2-dt")} />
    </TransferShell>
  );
}
