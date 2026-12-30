"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export function ScrollTop() {
  const pathname = usePathname();
  useEffect(() => {
    if (!("scrollRestoration" in window.history)) return;
    // Buyer pages share this history object, so give back whatever mode they had.
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);
  useEffect(() => {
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
