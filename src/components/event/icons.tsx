import type { ReactNode } from "react";

type IconProps = { filled?: boolean };

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function BackIcon() {
  return (
    <Svg>
      <path d="M15 5 8 12l7 7" {...stroke} />
    </Svg>
  );
}

export function DotsIcon() {
  return (
    <Svg>
      <circle cx="6" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" />
    </Svg>
  );
}

export function CalIcon() {
  return (
    <Svg>
      <rect x="4" y="5" width="16" height="15" rx="2" {...stroke} />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" {...stroke} />
    </Svg>
  );
}

export function PinIcon() {
  return (
    <Svg>
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" {...stroke} />
      <circle cx="12" cy="10" r="2.2" {...stroke} />
    </Svg>
  );
}

export function ShareIcon() {
  return (
    <Svg>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13" {...stroke} />
    </Svg>
  );
}

export function HeartIcon({ filled = false }: IconProps) {
  return (
    <Svg>
      <path
        d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChatIcon() {
  return (
    <Svg>
      <path d="M5 16.5 4 20l3.8-1.4A8 8 0 1 0 5 16.5z" {...stroke} />
    </Svg>
  );
}

export function ClockIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="8" {...stroke} />
      <path d="M12 8v5l3 2" {...stroke} />
    </Svg>
  );
}

export function InfoIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="8" {...stroke} />
      <path d="M12 11v5M12 8h.01" {...stroke} />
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

export function BellIcon() {
  return (
    <Svg>
      <path d="M6 16h12l-1.2-2.2V10a4.8 4.8 0 0 0-9.6 0v3.8L6 16z" {...stroke} />
      <path d="M10 16a2 2 0 0 0 4 0" {...stroke} />
    </Svg>
  );
}

export function FlagIcon() {
  return (
    <Svg>
      <path d="M6 4v16M6 5h11l-2 3.5L17 12H6" {...stroke} />
    </Svg>
  );
}
