import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { previewErrorAction } from "@/lib/nav/public-links";
import { appEnvironment } from "@/lib/runtime-env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Preview error",
};

export default async function PreviewErrorTrigger({
  searchParams,
}: {
  searchParams: Promise<{ trigger?: string | string[] }>;
}) {
  const params = await searchParams;
  const trigger = Array.isArray(params.trigger) ? params.trigger[0] : params.trigger;
  const action = previewErrorAction(appEnvironment(), trigger);
  switch (action) {
    case "missing":
      notFound();
    case "throw":
      throw new Error("Preview error");
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}
