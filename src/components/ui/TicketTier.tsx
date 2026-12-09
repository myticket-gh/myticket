import { MoneyText } from "./MoneyText";

export function TicketTier({
  name,
  detail,
  pesewas,
  selected,
  soldOut,
  onSelect,
}: {
  name: string;
  detail: string;
  pesewas: number;
  selected: boolean;
  soldOut?: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" className="sc-tier" aria-pressed={selected} disabled={soldOut} onClick={onSelect}>
      <span className="sc-tier-name">{name}</span>
      <span className="sc-tier-meta">{soldOut ? "Sold out" : detail}</span>
      <MoneyText pesewas={pesewas} />
    </button>
  );
}
