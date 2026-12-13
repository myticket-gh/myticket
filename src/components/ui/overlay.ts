let keyboardOpen = false;

if (typeof window !== "undefined") {
  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    keyboardOpen = true;
  });
  window.addEventListener("pointerdown", () => {
    keyboardOpen = false;
  });
}

export function focusFromKeyboard(): boolean {
  return keyboardOpen;
}

export function focusable(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])")].filter(
    (item) => item.tabIndex !== -1,
  );
}

export function parkOutside(layer: HTMLElement): () => void {
  const parked: HTMLElement[] = [];
  let node: HTMLElement | null = layer;
  while (node?.parentElement) {
    const parent: HTMLElement = node.parentElement;
    for (const child of parent.children) {
      if (child instanceof HTMLElement && child !== node && !child.inert) {
        child.inert = true;
        parked.push(child);
      }
    }
    if (parent === document.body) break;
    node = parent;
  }
  const previous = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  return () => {
    for (const item of parked) item.inert = false;
    document.body.style.overflow = previous;
  };
}

export function trapTab(event: KeyboardEvent, root: HTMLElement): void {
  if (event.key !== "Tab") return;
  const items = focusable(root);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !root.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !root.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

export function motionInstant(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.matchMedia("(min-width: 768px)").matches;
}
