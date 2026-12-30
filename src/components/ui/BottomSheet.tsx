"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { focusFromKeyboard, motionInstant, parkOutside, trapTab } from "./overlay";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
  openerRef?: { readonly current: HTMLElement | null };
  panelClassName?: string;
  subtitle?: string;
  lead?: ReactNode;
  portaled?: boolean;
};

export function BottomSheet({ open, onClose, title, children, className, openerRef, panelClassName = "", subtitle, lead, portaled = false }: Props) {
  const titleId = useId();
  const layerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const openRef = useRef(open);
  const onCloseRef = useRef(onClose);
  openRef.current = open;
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [wide, setWide] = useState(false);
  const checkout = panelClassName.includes("sc-checkout");
  const lift = portaled || checkout;
  const hideClose = wide && panelClassName.includes("sc-checkout-fit");
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    if (!lift) return;
    setHost(document.querySelector<HTMLElement>(".hm-root") ?? document.body);
  }, [lift]);

  useLayoutEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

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
    const paySheet = panelClassName.includes("sc-checkout");
    const couponDesktop = panelClassName.includes("sc-checkout-fit") && window.matchMedia("(min-width: 768px)").matches;
    if (couponDesktop || (paySheet && !focusFromKeyboard())) panelRef.current?.focus({ preventScroll: true });
    else closeRef.current?.focus();
  }, [visible, panelClassName]);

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
      if (openRef.current) return;
      const back = returnFocus.current;
      returnFocus.current = null;
      back?.focus();
    };
  }, [mounted, host]);

  if (!mounted) return null;

  const layer = (
    <div
      className="sc-layer"
      data-checkout={checkout ? "true" : undefined}
      ref={layerRef}
      aria-hidden={!open || !visible ? true : undefined}
      inert={!open || !visible ? true : undefined}
    >
      <div className="sc-scrim" onClick={onClose} />
      <div
        ref={panelRef}
        className={["sc-panel sc-sheet sheet", className, panelClassName].filter(Boolean).join(" ")}
        data-open={visible ? "true" : "false"}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="sc-grab-zone" aria-hidden="true">
          <div className="sc-grab" />
        </div>
        <div className="sc-sheet-head sheet-head">
          {lead}
          <div className="sc-sheet-titles">
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p className="sc-sheet-sub">{subtitle}</p> : null}
          </div>
          {hideClose ? null : (
            <button
              ref={closeRef}
              type="button"
              className="sc-btn sc-btn-quiet sheet-close"
              aria-label={checkout ? "Close" : undefined}
              onClick={onClose}
            >
              {checkout ? (
                <>
                  <span className="sc-sr">Close</span>
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                    <path d="M4 4l10 10M14 4L4 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </>
              ) : (
                "Close"
              )}
            </button>
          )}
        </div>
        <div className="sheet-body sc-sheet-body">{children}</div>
      </div>
    </div>
  );

  if (lift && host) return createPortal(layer, host);
  return layer;
}
