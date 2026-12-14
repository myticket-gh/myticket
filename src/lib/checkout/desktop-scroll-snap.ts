export type SnapSegment = {
  top: number;
  bottom: number;
  kind: "block" | "row" | "heading" | "total-shell";
};

const MAIN_BLOCK_SELECTOR = [
  ".sheet-scroll > .sc-field-error",
  ".sheet-scroll > .ck-banner",
  ".sheet-scroll > .sc-field",
  ".sheet-scroll > [role='status']",
  ".sheet-scroll > h3.ck-sec",
  ".sheet-scroll > .ck-nets",
  ".sheet-scroll > .ck-momo",
  ".sheet-scroll > button.ck-choice",
  ".sheet-scroll > .ck-ok",
  ".sheet-scroll > .ck-bad",
  ".sheet-scroll > .sc-btn-quiet",
].join(", ");

export const CHECKOUT_SNAP_BLOCK_SELECTOR = `${MAIN_BLOCK_SELECTOR}, .sheet-scroll > .ck-total`;

function segmentFromRect(el: HTMLElement, originTop: number, kind: SnapSegment["kind"]): SnapSegment {
  const r = el.getBoundingClientRect();
  return { top: r.top - originTop, bottom: r.bottom - originTop, kind };
}

/** Caller must set `scroll.scrollTop` to 0 before measuring. */
export function readSnapSegments(scroll: HTMLElement): SnapSegment[] {
  const originTop = scroll.getBoundingClientRect().top;
  const segments: SnapSegment[] = [];

  const blocks = Array.from(scroll.querySelectorAll<HTMLElement>(MAIN_BLOCK_SELECTOR));
  for (const el of blocks) {
    const kind = el.matches("h3.ck-sec") ? "heading" : "block";
    segments.push(segmentFromRect(el, originTop, kind));
  }

  for (const total of scroll.querySelectorAll<HTMLElement>(".sheet-scroll > .ck-total")) {
    const rows = total.querySelectorAll<HTMLElement>(
      ":scope > .ck-total-row, :scope > .ck-include, :scope > .ck-break p, :scope > .ck-fees, :scope > .ck-help",
    );
    for (const row of rows) {
      segments.push(segmentFromRect(row, originTop, "row"));
    }
    segments.push(segmentFromRect(total, originTop, "total-shell"));
  }

  return segments.sort((a, b) => a.top - b.top);
}

export function passesHeadingRule(edge: number, segments: SnapSegment[]): boolean {
  const visible = segments.filter((s) => s.bottom <= edge + 0.5);
  if (visible.length === 0) return true;
  const last = visible[visible.length - 1]!;
  return last.kind !== "heading";
}

export function edgeCutsSegment(edge: number, segments: SnapSegment[]): boolean {
  return segments.some((s) => {
    if (s.kind === "total-shell") return false;
    return s.top < edge - 0.5 && s.bottom > edge + 0.5;
  });
}

/** Client height for the scroll viewport at scrollTop 0, or null to clear max-height. */
export function pickSnapClientHeight(
  segments: SnapSegment[],
  naturalClient: number,
  contentScrollHeight: number,
): number | null {
  if (segments.length === 0) return null;
  if (contentScrollHeight <= naturalClient + 1) return null;

  const naturalOk = !edgeCutsSegment(naturalClient, segments) && passesHeadingRule(naturalClient, segments);
  if (naturalOk) return null;

  const candidates = [...new Set(segments.map((s) => s.bottom))].sort((a, b) => b - a);
  for (const c of candidates) {
    if (c > naturalClient + 0.5) continue;
    if (edgeCutsSegment(c, segments)) continue;
    if (!passesHeadingRule(c, segments)) continue;
    return c;
  }

  return null;
}

export function scrollChromeExtra(scroll: HTMLElement): number {
  return scroll.offsetHeight - scroll.clientHeight;
}

export function maxHeightPxForClient(scroll: HTMLElement, wantClient: number): number {
  return wantClient + scrollChromeExtra(scroll);
}

export function resolveSnapClientHeight(
  scroll: HTMLElement,
  segments: SnapSegment[],
  naturalClient: number,
  contentScrollHeight: number,
): number | null {
  let limit = naturalClient;
  const savedMax = scroll.style.maxHeight;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const want = pickSnapClientHeight(segments, limit, contentScrollHeight);
    if (want == null) {
      scroll.style.maxHeight = savedMax;
      return null;
    }
    scroll.style.maxHeight = `${maxHeightPxForClient(scroll, want)}px`;
    const actual = scroll.clientHeight;
    if (!edgeCutsSegment(actual, segments) && passesHeadingRule(actual, segments)) {
      scroll.style.maxHeight = savedMax;
      return want;
    }
    limit = actual - 1;
  }
  scroll.style.maxHeight = savedMax;
  return null;
}

export function computeSnapMaxHeightPx(
  scroll: HTMLElement,
  naturalClient: number,
  contentScrollHeight: number,
  segments: SnapSegment[],
): number | null {
  const wantClient = resolveSnapClientHeight(scroll, segments, naturalClient, contentScrollHeight);
  if (wantClient == null) return null;
  return maxHeightPxForClient(scroll, wantClient);
}