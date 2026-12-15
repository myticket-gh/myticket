import type { PosterTone } from "@/lib/tickets/my-tickets";

export function PosterMark({ tone, label, size }: { tone: PosterTone; label: string; size: "card" | "hero" | "banner" | "thumb" }) {
  return (
    <span className={`mtk-poster mtk-poster-${tone} mtk-poster-${size}`}>
      {label ? <span>{label}</span> : null}
    </span>
  );
}
