import { formatHomePrice } from "@/lib/events/home";

export function moneyLabel(pesewas: number, from = false): string {
  return formatHomePrice(pesewas, from);
}
