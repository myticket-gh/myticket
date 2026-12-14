"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { parkOutside, trapTab } from "@/components/ui/overlay";

import { CloseIcon } from "./icons";

export function BuyerSheet({
  title,
  leading,
  onClose,
  children,
}: {
  title: string;
  leading?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const node = panel.current;
    if (!node) return;
    const restore = parkOutside(node);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      else if (panel.current) trapTab(event, panel.current);
    }
    document.addEventListener("keydown", onKey);
    node.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      restore();
    };
  }, [onClose]);

  return (
    <div className="by-sheet">
      <div ref={panel} className="by-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="by-grab" aria-hidden="true" />
        <div className="by-head">
          <div className="by-title">
            {leading}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" className="by-x" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
