import type { Metadata } from "next";

import NotFound from "../not-found";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default function PreviewNotFound() {
  return <NotFound />;
}
