"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export function ScrollTop() {
  const pathname = usePathname();
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    const top = () => window.scrollTo(0, 0);
    top();
    const id = window.requestAnimationFrame(top);
    window.addEventListener("popstate", top);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("popstate", top);
    };
  }, [pathname]);
  return null;
}
