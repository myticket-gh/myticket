import { Suspense } from "react";
import type { Metadata } from "next";

import { MissingScreen } from "@/components/status/MissingScreen";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <Suspense fallback={null}>
      <MissingScreen />
    </Suspense>
  );
}
