import type { ReactNode } from "react";

import { SiteLink } from "@/components/shell/SiteLink";

export function PageColumn({ width, children }: { width: 720 | 960 | 1200; children: ReactNode }) {
  return (
    <div className="sc-column" data-width={String(width)}>
      {children}
    </div>
  );
}

export function BackControl({ href, children }: { href: string; children: string }) {
  return (
    <SiteLink className="sc-back" href={href}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 6l-6 6 6 6" />
      </svg>
      {children}
    </SiteLink>
  );
}

export function FormHelp() {
  return (
    <p className="sc-form-help">
      <SiteLink className="sc-text" href="/help">
        Help
      </SiteLink>
    </p>
  );
}
