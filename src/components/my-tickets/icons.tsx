import type { ReactNode } from "react";

type IconProps = { size?: number };

function Stroke({ size = 20, children }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export function LinkIcon({ size = 20 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M10 13.5a4 4 0 0 0 5.7.4l2.2-2.2a4 4 0 0 0-5.7-5.7l-1.2 1.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M14 10.5a4 4 0 0 0-5.7-.4l-2.2 2.2a4 4 0 0 0 5.7 5.7l1.2-1.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function ChevronIcon({ size = 18 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Stroke>
  );
}

export function CalendarIcon({ size = 16 }: IconProps) {
  return (
    <Stroke size={size}>
      <rect x="4" y="5.5" width="16" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4 10h16M8 3.5v4M16 3.5v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function ReceiptMini({ size = 16 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M7 3.5h7.2a1 1 0 0 1 1 1V19l-1.6-1-1.6 1-1.6-1-1.6 1-1.6-1L7 19V4.5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9.2 8h4.2M9.2 11h4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Stroke>
  );
}

export function DownloadIcon({ size = 18 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M12 4v10M8 10l4 4 4-4M5 19h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Stroke>
  );
}

export function TicketIcon({ size = 38 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M4 8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.2a2.2 2.2 0 0 0 0 4.1V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.2a2.2 2.2 0 0 0 0-4.1V8.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 7.5v9" stroke="currentColor" strokeWidth="1.6" strokeDasharray="1.6 2.2" strokeLinecap="round" />
    </Stroke>
  );
}
