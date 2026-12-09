"use client";

import { useState } from "react";

/* eslint-disable @next/next/no-img-element -- plain img, same as the homepage posters */
export function PosterSlot({ src, alt }: { src?: string | null; alt: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const showImage = Boolean(src) && broken !== src;
  return (
    <span className="sc-poster">
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={alt}
          width={800}
          height={800}
          loading="eager"
          decoding="async"
          onError={() => setBroken(src ?? null)}
        />
      ) : (
        <span className="sc-poster-empty">No poster</span>
      )}
    </span>
  );
}
