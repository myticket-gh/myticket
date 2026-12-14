export type SnapBlockRect = { top: number; bottom: number };

/** Direct pay-sheet blocks used for desktop scroll snapping (order preserved). */
export const CHECKOUT_SNAP_BLOCK_SELECTOR = [
  ".sheet-scroll > .sc-field-error",
  ".sheet-scroll > .ck-banner",
  ".sheet-scroll > .sc-field",
  ".sheet-scroll > [role='status']",
  ".sheet-scroll > h3.ck-sec",
  ".sheet-scroll > .ck-nets",
  ".sheet-scroll > .ck-momo",
  ".sheet-scroll > button.ck-choice",
  ".sheet-scroll > .ck-total",
  ".sheet-scroll > .ck-ok",
  ".sheet-scroll > .ck-bad",
  ".sheet-scroll > .sc-btn-quiet",
].join(", ");

export function readSnapBlocks(scroll: HTMLElement): SnapBlockRect[] {
  const scrollRect = scroll.getBoundingClientRect();
  const st = scroll.scrollTop;
  const nodes = Array.from(scroll.querySelectorAll<HTMLElement>(CHECKOUT_SNAP_BLOCK_SELECTOR)).filter((el) =>
    scroll.contains(el),
  );
  return nodes.map((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top - scrollRect.top + st, bottom: r.bottom - scrollRect.top + st };
  });
}

/**
 * Content-space Y of the scroll viewport bottom at rest (scrollTop = 0).
 * barTop should be the sticky action bar's top edge in viewport coordinates.
 */
export function scrollContentEdgeAtRest(scrollRectTop: number, scrollTop: number, clientHeight: number): number {
  return scrollTop + clientHeight;
}

/** Returns desired scroll content edge (scrollTop + clientHeight), or null to clear override. */
export function pickSnapContentEdge(blocks: SnapBlockRect[], contentEdge: number, fitsWithoutOverflow: boolean): number | null {
  if (blocks.length === 0) return null;
  if (fitsWithoutOverflow) return null;

  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    if (b.top < contentEdge && b.bottom > contentEdge) {
      const prev = i > 0 ? blocks[i - 1]! : null;
      return Math.ceil(prev ? prev.bottom : Math.max(0, b.top));
    }
  }

  for (let i = 0; i < blocks.length - 1; i += 1) {
    const a = blocks[i]!;
    const next = blocks[i + 1]!;
    if (a.bottom <= contentEdge && contentEdge <= next.top) return null;
  }

  if (contentEdge <= blocks[0]!.top) return null;

  const last = blocks[blocks.length - 1]!;
  if (contentEdge >= last.bottom) return null;

  return null;
}

export function scrollContentEdge(scroll: HTMLElement): number {
  return scroll.scrollTop + scroll.clientHeight;
}

/** Largest max-height that keeps the scroll content edge at or above wantEdge. */
export function maxHeightForContentEdge(scroll: HTMLElement, wantEdge: number): number {
  const saved = scroll.style.maxHeight;
  let lo = 0;
  let hi = scroll.scrollHeight + 240;
  let best = 0;
  for (let i = 0; i < 24; i += 1) {
    const mid = Math.ceil((lo + hi) / 2);
    scroll.style.maxHeight = mid > 0 ? `${mid}px` : "";
    const edge = scrollContentEdge(scroll);
    if (edge <= wantEdge + 0.5) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  scroll.style.maxHeight = saved;
  return best;
}