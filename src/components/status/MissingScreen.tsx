"use client";

import { useSearchParams } from "next/navigation";

import { missingQueryLine } from "@/lib/nav/public-links";

export function MissingQueryLine() {
  const params = useSearchParams();
  return missingQueryLine(params.get("q"));
}
