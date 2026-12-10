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
      <path d="m15 18-6-6 6-6" {...stroke} />
    </Svg>
  );
}

export function DotsIcon() {
  return (
    <Svg>
      <circle cx="5" cy="12" r="1" {...stroke} />
      <circle cx="12" cy="12" r="1" {...stroke} />
      <circle cx="19" cy="12" r="1" {...stroke} />
    </Svg>
  );
}

export function CalIcon() {
  return (
    <Svg>
      <rect x="3" y="4" width="18" height="18" rx="2" {...stroke} />
      <path d="M16 2v4M8 2v4M3 10h18" {...stroke} />
    </Svg>
  );
}

export function PinIcon() {
  return (
    <Svg>
      <path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0" {...stroke} />
      <circle cx="12" cy="10" r="3" {...stroke} />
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
        d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"
        {...stroke}
        fill={filled ? "currentColor" : "none"}
      />
    </Svg>
  );
}

export function ChatIcon() {
  return (
    <Svg>
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" {...stroke} />
    </Svg>
  );
}

export function ClockIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="10" {...stroke} />
      <path d="M12 6v6l4 2" {...stroke} />
    </Svg>
  );
}

export function InfoIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="10" {...stroke} />
      <path d="M12 16v-4M12 8h.01" {...stroke} />
    </Svg>
  );
}

export function ChevronIcon() {
  return (
    <Svg>
      <path d="m9 18 6-6-6-6" {...stroke} />
    </Svg>
  );
}

export function BellIcon() {
  return (
    <Svg>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" {...stroke} />
    </Svg>
  );
}

export function FlagIcon() {
  return (
    <Svg>
      <path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 8 2a6 6 0 0 0 3.6-1.2 1 1 0 0 1 1.4.8v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a8 8 0 0 0-4 1" {...stroke} />
    </Svg>
  );
}
