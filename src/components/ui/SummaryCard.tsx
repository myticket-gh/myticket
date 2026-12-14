import type { ReactNode } from "react";

import { MoneyText } from "./MoneyText";

export function SummaryCard({
  title,
  lines,
  totalPesewas,
  totalLabel = "Total",
  action,
  className = "",
}: {
  title: string;
  lines: { label: string; value: string }[];
  totalPesewas: number;
  totalLabel?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <aside className={`sc-summary ${className}`.trim()}>
      <h2>{title}</h2>
      {lines.map((line) => (
        <p key={line.label}>
          <span>{line.label}</span> {line.value}
        </p>
      ))}
      <p>
        {totalLabel} <MoneyText pesewas={totalPesewas} />
      </p>
      {action}
    </aside>
  );
}
