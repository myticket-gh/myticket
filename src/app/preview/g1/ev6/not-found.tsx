import type { Metadata } from "next";

import MissingEvent from "@/app/e/[slug]/not-found";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default function PreviewMissingEvent() {
  return <MissingEvent />;
}
