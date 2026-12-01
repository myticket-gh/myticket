"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  openerRef?: React.RefObject<HTMLElement | null>;
};

export function BottomSheet({ open, onClose, title, children, openerRef }: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const openerEl = openerRef?.current ?? null;
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      (openerEl ?? prev)?.focus();
    };
  }, [open, onClose, openerRef]);

  if (!open) return null;

  return (
    <>
      <button type="button" className="sheet-scrim" aria-label="Close" onClick={onClose} />
      <div
        ref={panelRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between" }}>
          <h2 id={titleId} style={{ margin: 0, fontFamily: "var(--display)", fontSize: 20 }}>
            {title}
          </h2>
          <button ref={closeRef} type="button" className="btn-quiet btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div style={{ padding: "0 16px 24px", overflow: "auto" }}>{children}</div>
        <p className="muted" style={{ fontSize: 13, padding: "0 16px 16px", display: "none" }}>
          <span className="ds-dialog-note" />
        </p>
      </div>
    </>
  );
}