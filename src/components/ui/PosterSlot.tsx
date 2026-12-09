/* eslint-disable @next/next/no-img-element -- plain img, same as the homepage posters */
export function PosterSlot({ src, alt }: { src?: string | null; alt: string }) {
  return (
    <span className="sc-poster">
      {src ? (
        <img src={src} alt={alt} width={800} height={800} loading="eager" decoding="async" />
      ) : (
        <span className="sc-poster-empty">No poster</span>
      )}
    </span>
  );
}
