import { moneyLabel } from "@/lib/ui/money";

export function MoneyText({ pesewas, from = false }: { pesewas: number; from?: boolean }) {
  return <span className="sc-money">{moneyLabel(pesewas, from)}</span>;
}
