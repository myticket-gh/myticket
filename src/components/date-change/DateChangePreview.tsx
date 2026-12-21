import { DateChangeChoiceView, DateChangeDone, DateChangeProve } from "@/components/date-change/DateChangeScreens";
import type { DateChangeFrameId } from "@/lib/date-change/frames";
import "@/styles/date-change.css";

export function DateChangePreview({ id }: { id: DateChangeFrameId }) {
  switch (id) {
    case "pp0":
      return <DateChangeProve preview />;
    case "pp1":
      return <DateChangeChoiceView preview />;
    case "pp2":
      return <DateChangeDone preview kind="refund" />;
    case "pp3":
      return <DateChangeDone preview kind="keep" />;
    default: {
      const never: never = id;
      return never;
    }
  }
}
