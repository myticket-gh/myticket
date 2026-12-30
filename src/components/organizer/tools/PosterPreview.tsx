"use client";

import { useId, useState } from "react";

export function PosterPreview({ src, inputName = "poster" }: { src?: string | null; inputName?: string }) {
  const usable = src && !src.includes("example-poster") ? src : null;
  const [preview, setPreview] = useState<string | null>(usable);
  const inputId = useId();

  function onFile(file: File | undefined) {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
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
