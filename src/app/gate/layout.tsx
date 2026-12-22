import type { Viewport } from "next";

export const viewport: Viewport = {
  themeColor: "#151515",
};

export default function GateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
