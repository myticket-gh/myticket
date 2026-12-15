"use client";

import type { PublicInfoId } from "@/lib/public-info/frames";

import { frameScreen } from "./screens";

export function PublicInfoPreview({ id }: { id: PublicInfoId }) {
  return frameScreen(id);
}
