import type { ReactNode } from "react";

export function EmptyState({ line, action }: { line: string; action: ReactNode }) {
  return (
    <div className="sc-empty">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="6" width="16" height="12" rx="2" />
        <path d="M8 10h8M8 14h5" />
      </svg>
      <p>{line}</p>
      {action}
    </div>
  );
}
