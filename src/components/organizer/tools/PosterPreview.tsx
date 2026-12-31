"use client";

import { useEffect, useId, useRef, useState } from "react";

const POSTER_MAX_BYTES = 5_000_000;
const POSTER_ERROR = "Use a JPG, PNG, or WebP poster under 5 MB.";

type PosterMime = "image/jpeg" | "image/png" | "image/webp";

/** Same magic-byte sniff the server uses, so a renamed non-image is rejected before preview. */
function sniffPosterMime(bytes: Uint8Array): PosterMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function canDecode(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth > 0 && image.naturalHeight > 0);
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

export function PosterPreview({ src, inputName = "poster" }: { src?: string | null; inputName?: string }) {
  const usable = src && !src.includes("example-poster") ? src : null;
  const [preview, setPreview] = useState<string | null>(usable);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const objectUrl = useRef<string | null>(null);
  const checkId = useRef(0);

  function releasePreview() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }

  useEffect(() => releasePreview, []);

  async function onFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const check = ++checkId.current;

    const reject = () => {
      if (check !== checkId.current) return;
      // Drop the invalid file so it is not submitted, and keep the last good preview.
      input.value = "";
      setError(POSTER_ERROR);
    };

    if (file.size === 0 || file.size > POSTER_MAX_BYTES) {
      reject();
      return;
    }
    const declared = file.type.toLowerCase();
    if (declared && declared !== "image/jpeg" && declared !== "image/png" && declared !== "image/webp") {
      reject();
      return;
    }

    let sniffed: PosterMime | null = null;
    try {
      sniffed = sniffPosterMime(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    } catch {
      sniffed = null;
    }
    if (check !== checkId.current) return;
    if (!sniffed) {
      reject();
      return;
    }

    const next = URL.createObjectURL(file);
    const decoded = await canDecode(next);
    if (check !== checkId.current) {
      URL.revokeObjectURL(next);
      return;
    }
    if (!decoded) {
      URL.revokeObjectURL(next);
      reject();
      return;
    }

    releasePreview();
    objectUrl.current = next;
    setPreview(next);
    setError(null);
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
          accept="image/jpeg,image/png,image/webp"
          aria-label={preview ? "Change poster" : "Add poster"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => void onFile(event.currentTarget)}
        />
      </div>
      <label className="ot-change ot-poster-change" htmlFor={inputId}>
        Change poster
      </label>
      {error ? (
        <p className="ot-poster-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
