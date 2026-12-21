"use client";

import type { SecurityFrameId } from "@/lib/account/security-frames";

import { SecurityPreview } from "./SecurityScreen";

export function AccountSecurityPreview({ id }: { id: SecurityFrameId }) {
  return <SecurityPreview id={id} />;
}
