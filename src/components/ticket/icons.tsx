import type { ReactNode } from "react";

type IconProps = { size?: number };

function Stroke({ size = 20, children }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export function CheckIcon({ size = 46 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M5 12.5 9.5 17 19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </Stroke>
  );
}

export function WifiOffIcon({ size = 20 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M4 9.5a12 12 0 0 1 16 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7.2 12.6a7.2 7.2 0 0 1 9.6 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 18.2h.01" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M5 5l14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function MailIcon({ size = 20 }: IconProps) {
  return (
    <Stroke size={size}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="m4.5 7 7.5 6L19.5 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Stroke>
  );
}

export function ChatIcon({ size = 20 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M6 16.5 4 20l4.2-1.6A8.5 8.5 0 1 0 6 16.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </Stroke>
  );
}

export function WalletIcon({ size = 20 }: IconProps) {
  return (
    <Stroke size={size}>
      <rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 10h18" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 14.5h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function SunIcon({ size = 20 }: IconProps) {
  return (
    <Stroke size={size}>
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function SendIcon({ size = 18 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M4 12 20 4l-6 16-2.2-6.2L4 12Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </Stroke>
  );
}

export function ReceiptIcon({ size = 40 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M7 3.5h10a1 1 0 0 1 1 1V20l-2-1.2-2 1.2-2-1.2-2 1.2-2-1.2-2 1.2V4.5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9 8h6M9 11.5h6M9 15h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Stroke>
  );
}

export function BackIcon({ size = 20 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M15 5 8 12l7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Stroke>
  );
}

export function CloseIcon({ size = 16 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="m7 7 10 10M17 7 7 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function ShareIcon({ size = 18 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M12 4v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="m8 8 4-4 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 12v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function PlusIcon({ size = 18 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M12 6v12M6 12h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Stroke>
  );
}

export function HelpIcon({ size = 16 }: IconProps) {
  return (
    <Stroke size={size}>
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.2 2.4c-.7.3-1.2.8-1.2 1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 17h.01" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </Stroke>
  );
}

export function RefreshIcon({ size = 18 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M19 12a7 7 0 1 1-2-4.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M19 5v4h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Stroke>
  );
}

export function AlertIcon({ size = 18 }: IconProps) {
  return (
    <Stroke size={size}>
      <path d="M12 4 3.5 19h17L12 4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 10v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 16.5h.01" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </Stroke>
  );
}
