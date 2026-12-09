import type { ReactNode } from "react";

import { MoneyText } from "./MoneyText";

export function SummaryCard({
  title,
  lines,
  totalPesewas,
  action,
}: {
  title: string;
  lines: { label: string; value: string }[];
  totalPesewas: number;
  action: ReactNode;
}) {
  return (
    <aside className="sc-summary">
      <h2>{title}</h2>
      {lines.map((line) => (
        <p key={line.label}>
          <span>{line.label}</span> {line.value}
        </p>
      ))}
      <p>
        Total <MoneyText pesewas={totalPesewas} />
      </p>
      {action}
    </aside>
  );
}
