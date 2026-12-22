"use client";

import { useEffect } from "react";

export function BrowseTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}
