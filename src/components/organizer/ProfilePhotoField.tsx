"use client";

import { useEffect, useId, useRef, useState } from "react";

export function ProfilePhotoField({
  logoUrl,
  initial,
}: {
  logoUrl?: string | null;
  initial: string;
}) {
  const [preview, setPreview] = useState<string | null>(logoUrl ?? null);
  const inputId = useId();
  const objectUrl = useRef<string | null>(null);

  function releasePreview() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }

  useEffect(() => releasePreview, []);
  return (
    <div className="og-profile-photo">
      <label className="hb-avatar hb-avatar-link og-profile-photo-hit" htmlFor={inputId}>
        {preview ? <img className="hb-avatar-img" src={preview} alt="" /> : (initial || "O").slice(0, 1).toUpperCase()}
        <input
          id={inputId}
          className="ot-poster-file og-profile-file"
          name="avatar"
          type="file"
          accept="image/*"
          aria-label="Upload profile picture"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            releasePreview();
            const next = URL.createObjectURL(file);
            objectUrl.current = next;
            setPreview(next);
          }}
        />
      </label>
      <label className="og-profile-change" htmlFor={inputId}>
        {preview ? "Change profile picture" : "Upload profile picture"}
      </label>
    </div>
  );
}
