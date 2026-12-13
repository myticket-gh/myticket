"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { motionInstant, parkOutside, trapTab } from "./overlay";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
  openerRef?: { readonly current: HTMLElement | null };
  panelClassName?: string;
};

export function BottomSheet({ open, onClose, title, children, className, openerRef, panelClassName = "" }: Props) {
  const titleId = useId();
  const layerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) {
      const current = document.activeElement;
      returnFocus.current = openerRef?.current ?? (current instanceof HTMLElement ? current : null);
      setMounted(true);
      const frame = window.setTimeout(() => setVisible(true), motionInstant() ? 0 : 20);
      return () => window.clearTimeout(frame);
    }
    setVisible(false);
    const frame = window.setTimeout(() => setMounted(false), motionInstant() ? 0 : 280);
    return () => window.clearTimeout(frame);
  }, [open, openerRef]);

  useEffect(() => {
    if (!visible) return;
    closeRef.current?.focus();
  }, [visible]);

  useLayoutEffect(() => {
    if (open) return;
    const layer = layerRef.current;
    const active = document.activeElement;
    if (!layer || !(active instanceof HTMLElement) || !layer.contains(active)) return;
    active.blur();
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    const layer = layerRef.current;
    if (!layer) return;
    const release = parkOutside(layer);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      const panel = layer.querySelector<HTMLElement>("[role='dialog']");
      if (panel) trapTab(event, panel);
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      release();
      const back = returnFocus.current;
      returnFocus.current = null;
      back?.focus();
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      className="sc-layer"
      ref={layerRef}
      aria-hidden={!open || !visible ? true : undefined}
      inert={!open || !visible ? true : undefined}
    >
      <div className="sc-scrim" onClick={onClose} />
      <div
        className={["sc-panel sc-sheet sheet", className, panelClassName].filter(Boolean).join(" ")}
        data-open={visible ? "true" : "false"}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="sc-grab" aria-hidden="true" />
        <div className="sc-sheet-head sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button ref={closeRef} type="button" className="sc-btn sc-btn-quiet sheet-close" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
