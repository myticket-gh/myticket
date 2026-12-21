import {
  MoneyOwedScreen,
  PayBackScreen,
  PayoutConfirmScreen,
  PayoutFailedScreen,
  RefundsCancelledScreen,
  RefundsProgressScreen,
  SalesPausedDebtScreen,
} from "./Screens";
import type { MoneyFrameId } from "./frames";

export function MoneyPreview({ id }: { id: MoneyFrameId }) {
  switch (id) {
    case "rp1":
      return <RefundsCancelledScreen />;
    case "rp1w":
      return <RefundsProgressScreen />;
    case "sx1":
      return <PayoutConfirmScreen />;
    case "sx2":
      return <PayoutConfirmScreen error />;
    case "po3":
      return <PayoutFailedScreen changeHref="/preview/g1/po1" />;
    case "db1":
      return <MoneyOwedScreen />;
    case "db2":
      return <SalesPausedDebtScreen />;
    case "db3":
      return <PayBackScreen />;
    default: {
      const exhaustive: never = id;
      return exhaustive;
    }
  }
}
