import type { CategoryId } from "@/lib/events/home";

type IconProps = { className?: string };

function Stroke({ d, className }: IconProps & { d: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function SearchIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

export function MenuIcon({ className }: IconProps) {
  return <Stroke className={className} d="M5 8h14M5 12h14M5 16h14" />;
}

export function CloseIcon({ className }: IconProps) {
  return <Stroke className={className} d="M6 6l12 12M18 6L6 18" />;
}

export function TicketIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H20v3.2a2.3 2.3 0 0 0 0 4.6V17H6.5A2.5 2.5 0 0 1 4 14.5v-6Z" />
      <path d="M9 6v11" />
    </svg>
  );
}

export function ChevronIcon({ className }: IconProps) {
  return <Stroke className={className} d="M6 9l6 6 6-6" />;
}

export function ChevronRightIcon({ className }: IconProps) {
  return <Stroke className={className} d="M9 6l6 6-6 6" />;
}

export function ChevronLeftIcon({ className }: IconProps) {
  return <Stroke className={className} d="M15 6l-6 6 6 6" />;
}

export function FilterIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

const CATEGORY_PATHS: Record<CategoryId, string> = {
  music: "M9 18V6l10-2v12M6.5 18a2.5 2.5 0 1 0 0.01 0M16.5 16a2.5 2.5 0 1 0 0.01 0",
  nightlife: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  food: "M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 21V3c-2.2 0-3.5 2.5-3.5 6v4H17",
  art: "M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2.2-.6-1.4.3-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z",
  comedy: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 14.5c1 1.6 2.4 2.5 4 2.5s3-.9 4-2.5M9 9.5h.01M15 9.5h.01",
  church: "M12 2v4M10 4h4M5 21V11l7-5 7 5v10M10 21v-4a2 2 0 0 1 4 0v4M3 21h18",
  talk: "M3 4h18v12H3zM8 20h8M12 16v4M7 12l3-3 2 2 4-4",
  sport: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 3c3 4 3 14 0 18M12 3c-3 4-3 14 0 18M3 12h18",
  family: "M8 7a3 3 0 1 0 0.01 0M17 9a2.2 2.2 0 1 0 0.01 0M3 21v-2a5 5 0 0 1 10 0v2M14 21v-1.5a3.5 3.5 0 0 1 7 0V21",
};

export function CategoryIcon({ id }: { id: CategoryId }) {
  return (
    <svg className="hm-cat-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d={CATEGORY_PATHS[id]} />
      {id === "art" ? (
        <>
          <circle cx="7.5" cy="11" r="1.2" />
          <circle cx="10.5" cy="7" r="1.2" />
          <circle cx="15.5" cy="7.5" r="1.2" />
        </>
      ) : null}
    </svg>
  );
}
