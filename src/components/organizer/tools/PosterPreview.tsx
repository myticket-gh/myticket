"use client";

import { useEffect, useId, useRef, useState } from "react";

export function PosterPreview({ src, inputName = "poster" }: { src?: string | null; inputName?: string }) {
  const usable = src && !src.includes("example-poster") ? src : null;
  const [preview, setPreview] = useState<string | null>(usable);
  const inputId = useId();
  const objectUrl = useRef<string | null>(null);

  function releasePreview() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }

  useEffect(() => releasePreview, []);

  function onFile(file: File | undefined) {
    if (!file) return;
    releasePreview();
    const next = URL.createObjectURL(file);
    objectUrl.current = next;
    setPreview(next);
  }

  return (
    <div className="ot-poster-wrap">
      <div className="ot-poster">
        {preview ? (
          <img className="ot-poster-img" src={preview} alt="Event poster" />
        ) : (
          <span aria-hidden="true">
            SUN
            <br />
            SET
          </span>
        )}
        <input
          id={inputId}
          className="ot-poster-file"
          name={inputName}
          type="file"
          accept="image/*"
          aria-label={preview ? "Change poster" : "Add poster"}
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </div>
      <label className="ot-change ot-poster-change" htmlFor={inputId}>
        Change poster
      </label>
    </div>
  );
}
