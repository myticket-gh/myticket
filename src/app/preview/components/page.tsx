import type { Metadata } from "next";

import { ComponentsGallery } from "@/components/ui/ComponentsGallery";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Tickets and payment",
  robots: { index: false, follow: false },
};

export default function ComponentsPreviewPage() {
  return (
    <div className="hm-root">
      <ComponentsGallery />
    </div>
  );
}
