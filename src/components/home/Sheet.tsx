"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { CloseIcon } from "./icons";

type Props = {
  open: boolean;
  title: string;
  from: "top" | "bottom";
  onClose: () => void;
  sheetId?: string;
  variant?: "menu";
  children: ReactNode;
};

function motionOff(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Sheet({ open, title, from, onClose, sheetId, variant, children }: Props) {
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const wasMounted = useRef(false);
  const shownRef = useRef(false);
  if (!mounted) shownRef.current = false;
  else if (visible) shownRef.current = true;
  const shown = shownRef.current;

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setMounted(true);
      const frame = window.setTimeout(() => setVisible(true), motionOff() ? 0 : 20);
      return () => window.clearTimeout(frame);
    }
    setVisible(false);
    const centered = from === "bottom" && window.matchMedia("(min-width: 768px)").matches;
    const frame = window.setTimeout(() => setMounted(false), motionOff() || centered ? 0 : 280);
    return () => window.clearTimeout(frame);
  }, [open, from]);

  useLayoutEffect(() => {
    if (!mounted) return;
    const root = document.getElementById(titleId)?.closest<HTMLElement>("[data-hm-sheet]");
    if (!root) return;
    const page = root.closest(".hm-root");
    const parked: HTMLElement[] = [];
    if (page) {
      for (const node of page.children) {
        if (node instanceof HTMLElement && !node.contains(root)) {
          node.inert = true;
          parked.push(node);
        }
      }
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (visible) {
      const field = root.querySelector<HTMLElement>("input[data-autofocus], textarea[data-autofocus]");
      (field ?? root.querySelector<HTMLElement>("[data-autofocus]"))?.focus();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !root) return;
      const items = [...root.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea")].filter(
        (item) => !item.hasAttribute("disabled") && item.tabIndex !== -1,
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      const onTitle = active instanceof HTMLElement && active.hasAttribute("data-autofocus") && !items.includes(active);
      if (event.shiftKey && (active === first || onTitle || !root.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !root.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      for (const node of parked) node.inert = false;
      document.body.style.overflow = previousOverflow;
    };
  }, [mounted, visible, titleId, onClose]);

  useEffect(() => {
    if (mounted) {
      wasMounted.current = true;
      return;
    }
    if (!wasMounted.current) return;
    wasMounted.current = false;
    const back = returnFocus.current;
    returnFocus.current = null;
    back?.focus();
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div className="hm-layer" data-open={visible ? "true" : "false"} data-shown={shown ? "true" : "false"}>
      <div className="hm-scrim" onClick={onClose} />
      <div
        className={variant === "menu" ? "hm-sheet hm-sheet-menu" : "hm-sheet"}
        id={sheetId}
        data-hm-sheet=""
        data-from={from}
        data-variant={variant}
        data-open={visible ? "true" : "false"}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="hm-grab" aria-hidden="true" />
        <div className="hm-sheet-head">
          <h2 id={titleId} tabIndex={-1} data-autofocus="">
            {title}
          </h2>
          <button type="button" className="hm-icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
