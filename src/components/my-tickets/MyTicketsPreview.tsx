import { qrSvg } from "@/lib/tickets/qr";
import { sampleCancel, sampleList, sampleReceipt, type MyTicketsPreviewId } from "@/lib/tickets/my-tickets";

import { CancelScreen } from "./CancelScreen";
import { MyTicketsScreen } from "./MyTicketsScreen";
import { ReceiptScreen } from "./ReceiptScreen";
import { TicketsShell } from "./TicketsShell";

export async function MyTicketsPreview({ id }: { id: MyTicketsPreviewId }) {
  switch (id) {
    case "a6":
      return (
        <TicketsShell screen="a6">
          <MyTicketsScreen {...sampleList("upcoming", true)} />
        </TicketsShell>
      );
    case "a7":
      return (
        <TicketsShell screen="a7">
          <MyTicketsScreen {...sampleList("past", true)} />
        </TicketsShell>
      );
    case "es1":
      return (
        <TicketsShell screen="es1">
          <MyTicketsScreen {...sampleList("empty", true)} />
        </TicketsShell>
      );
    case "sk3":
      return (
        <TicketsShell screen="sk3">
          <MyTicketsScreen {...sampleList("loading", true)} />
        </TicketsShell>
      );
    case "rc1":
      return (
        <TicketsShell screen="rc1">
          <ReceiptScreen view={sampleReceipt(true)} />
        </TicketsShell>
      );
    case "b7":
      return (
        <TicketsShell screen="b7" cancel>
          <CancelScreen model={sampleCancel(true, await qrSvg("myticket:preview:carols"))} />
        </TicketsShell>
      );
    default: {
      const never: never = id;
      return never;
    }
  }
}
