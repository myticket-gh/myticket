import type { PosterArt as Poster } from "@/lib/discover/types";

export function PosterArt({ art, label }: { art: Poster; label: string }) {
  return (
    <span className={`ds-art ds-art-${art.tone}${art.spot ? ` ds-art-${art.spot}` : ""}`} aria-hidden="true">
      <span className="ds-art-a" />
      <span className="ds-art-b" />
      <span className="ds-art-text">
        {art.lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
      <span className="ds-sr">{label}</span>
    </span>
  );
}
