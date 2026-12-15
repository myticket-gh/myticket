import { MyTicketsScreen } from "@/components/my-tickets/MyTicketsScreen";
import { TicketsShell } from "@/components/my-tickets/TicketsShell";
import { sampleList } from "@/lib/tickets/my-tickets";

export default function MyTicketsLoading() {
  return (
    <TicketsShell screen="sk3">
      <MyTicketsScreen {...sampleList("loading", false)} />
    </TicketsShell>
  );
}
