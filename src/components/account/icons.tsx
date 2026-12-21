import type { ReactNode } from "react";

function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      {children}
    </svg>
  );
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function BackIcon() {
  return (
    <Svg>
      <path d="M15 5 8 12l7 7" {...stroke} />
    </Svg>
  );
}

export function ChevronIcon() {
  return (
    <Svg>
      <path d="m9 6 6 6-6 6" {...stroke} />
    </Svg>
  );
}

export function CloseIcon() {
  return (
    <Svg>
      <path d="M7 7l10 10M17 7 7 17" {...stroke} />
    </Svg>
  );
}

export function TicketRowIcon() {
  return (
    <Svg>
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z" {...stroke} />
    </Svg>
  );
}

export function HeartRowIcon() {
  return (
    <Svg>
      <path d="M12 19s-7-4.4-7-8.2A3.6 3.6 0 0 1 12 8a3.6 3.6 0 0 1 7 2.8C19 14.6 12 19 12 19Z" {...stroke} />
    </Svg>
  );
}

export function ReceiptIcon() {
  return (
    <Svg>
      <path d="M7 3h10v18l-2-1.4L13 21l-2-1.4L9 21l-2-1.4L5 21V5a2 2 0 0 1 2-2Z" {...stroke} />
      <path d="M9 8h6M9 12h6" {...stroke} />
    </Svg>
  );
}

export function MegaphoneIcon() {
  return (
    <Svg>
      <path d="M4 10v4h3l6 4V6L7 10H4Z" {...stroke} />
      <path d="M16 9a4 4 0 0 1 0 6" {...stroke} />
    </Svg>
  );
}

export function GearIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="3" {...stroke} />
      <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" {...stroke} />
    </Svg>
  );
}

export function HelpIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="9" {...stroke} />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.2 2.4c-.7.3-1.2.8-1.2 1.6V14" {...stroke} />
      <path d="M12 17h.01" {...stroke} />
    </Svg>
  );
}

export function LogoutIcon() {
  return (
    <Svg>
      <path d="M10 7V5H5v14h5v-2" {...stroke} />
      <path d="M10 12h9M16 8l4 4-4 4" {...stroke} />
    </Svg>
  );
}

export function MailIcon() {
  return (
    <Svg>
      <path d="M4 7h16v10H4Z" {...stroke} />
      <path d="m4 7 8 6 8-6" {...stroke} />
    </Svg>
  );
}

export function ChatIcon() {
  return (
    <Svg>
      <path d="M5 16.5 6.2 14A7 7 0 1 1 12 19H7Z" {...stroke} />
    </Svg>
  );
}

export function KeyIcon() {
  return (
    <Svg>
      <circle cx="8" cy="14" r="3" {...stroke} />
      <path d="M11 14h9l-2 2 2 2" {...stroke} />
    </Svg>
  );
}

export function SunIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="3.2" {...stroke} />
      <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18" {...stroke} />
    </Svg>
  );
}

export function BellIcon() {
  return (
    <Svg>
      <path d="M6 16h12l-1.2-2.2V10a4.8 4.8 0 0 0-9.6 0v3.8L6 16Z" {...stroke} />
      <path d="M10 16a2 2 0 0 0 4 0" {...stroke} />
    </Svg>
  );
}

export function BlockIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="8" {...stroke} />
      <path d="m7 7 10 10" {...stroke} />
    </Svg>
  );
}

export function FeedbackIcon() {
  return (
    <Svg>
      <path d="M5 6h14v9H8l-3 3V6Z" {...stroke} />
    </Svg>
  );
}

export function ImageIcon() {
  return (
    <Svg>
      <path d="M4 6h16v12H4Z" {...stroke} />
      <path d="m4 15 4-3 3 2 3-4 6 5" {...stroke} />
    </Svg>
  );
}

export function CheckIcon() {
  return (
    <Svg className="ac-check">
      <path d="m5 12 5 5L20 7" {...stroke} strokeWidth={2.4} />
    </Svg>
  );
}

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" />
      <path fill="#34A853" d="M12 22c2.7 0 5-0.9 6.6-2.5l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.4 13.9A6 6 0 0 1 6.1 12c0-.7.1-1.3.3-1.9V7.5H3.1A10 10 0 0 0 2 12c0 1.6.4 3.1 1.1 4.5l3.3-2.6Z" />
      <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.7 9.4 5.9 12 5.9Z" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <Svg>
      <path d="M12 6v12M6 12h12" {...stroke} />
    </Svg>
  );
}
