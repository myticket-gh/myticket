"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { Button } from "./Button";
import { parkOutside, trapTab } from "./overlay";

export function AlertDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const layerRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) return;
    const current = document.activeElement;
    const back = current instanceof HTMLElement ? current : null;
    const layer = layerRef.current;
    if (!layer) {
      return () => {
        back?.focus();
      };
    }
    const release = parkOutside(layer);
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      const panel = layer.querySelector<HTMLElement>("[role='alertdialog']");
      if (panel) trapTab(event, panel);
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      release();
      back?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="sc-layer" ref={layerRef}>
      <div className="sc-scrim" />
      <div className="sc-panel sc-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="sc-sheet-head">
          <h2 id={titleId}>{title}</h2>
        </div>
        <div className="sheet-body sc-dialog-body">
          {children}
          <div className="sc-actions">
            <Button variant="quiet" ref={cancelRef} onClick={onCancel}>
              {cancelLabel}
            </Button>
            <Button variant={danger ? "danger-quiet" : "primary"} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
