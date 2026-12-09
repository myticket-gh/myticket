import type { ReactNode } from "react";

export function Toast({ children }: { children: ReactNode }) {
  return (
    <p className="sc-toast" role="status">
      {children}
    </p>
  );
}
