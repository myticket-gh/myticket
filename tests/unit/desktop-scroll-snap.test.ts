import { describe, expect, it } from "vitest";

import {
  edgeCutsSegment,
  maxHeightPxForClient,
  passesHeadingRule,
  pickSnapClientHeight,
  type SnapSegment,
} from "@/lib/checkout/desktop-scroll-snap";

const blocks: SnapSegment[] = [
  { top: 0, bottom: 80, kind: "block" },
  { top: 88, bottom: 130, kind: "block" },
  { top: 138, bottom: 200, kind: "block" },
];

describe("pickSnapClientHeight", () => {
  it("clears override when content fits", () => {
    expect(pickSnapClientHeight(blocks, 260, 200)).toBeNull();
  });

  it("clears when the natural viewport ends in a gap with a valid heading rule", () => {
    expect(pickSnapClientHeight(blocks, 135, 300)).toBeNull();
  });

  it("snaps to the previous block bottom when the natural edge cuts a block", () => {
    expect(pickSnapClientHeight(blocks, 150, 300)).toBe(130);
    expect(pickSnapClientHeight(blocks, 100, 300)).toBe(80);
  });

  it("snaps to a total-card row boundary instead of stopping before the card", () => {
    const segments: SnapSegment[] = [
      { top: 520, bottom: 598.9, kind: "block" },
      { top: 598.9, bottom: 648, kind: "row" },
      { top: 656, bottom: 696, kind: "row" },
      { top: 704, bottom: 760, kind: "row" },
      { top: 768, bottom: 785.2, kind: "row" },
      { top: 793, bottom: 815, kind: "row" },
      { top: 598.9, bottom: 815, kind: "total-shell" },
    ];
    expect(edgeCutsSegment(785.2, segments)).toBe(false);
    expect(edgeCutsSegment(640, segments)).toBe(true);
    expect(pickSnapClientHeight(segments, 799, 900)).toBe(785.2);
  });

  it("rejects a lone section heading at the bottom", () => {
    const withHeading: SnapSegment[] = [
      { top: 0, bottom: 100, kind: "block" },
      { top: 108, bottom: 130, kind: "heading" },
      { top: 138, bottom: 220, kind: "block" },
    ];
    expect(pickSnapClientHeight(withHeading, 132, 400)).toBe(100);
    expect(passesHeadingRule(130, withHeading)).toBe(false);
    expect(passesHeadingRule(100, withHeading)).toBe(true);
  });
});

describe("maxHeightPxForClient", () => {
  it("adds scroll chrome to the wanted client height", () => {
    const scroll = { offsetHeight: 310, clientHeight: 300 } as HTMLElement;
    expect(maxHeightPxForClient(scroll, 240)).toBe(250);
  });
});

describe("pickSnapClientHeight for 1024×600 offsets", () => {
  it("snaps above the phone field when the natural edge cuts the email row", () => {
    const segments: SnapSegment[] = [
      { top: 84, bottom: 167, kind: "block" },
      { top: 175, bottom: 258, kind: "block" },
      { top: 266, bottom: 376, kind: "block" },
    ];
    expect(pickSnapClientHeight(segments, 234, 817)).toBe(167);
    expect(edgeCutsSegment(234, segments)).toBe(true);
  });
});

describe("edgeCutsSegment", () => {
  it("detects a cut through a segment", () => {
    expect(edgeCutsSegment(150, blocks)).toBe(true);
    expect(edgeCutsSegment(130, blocks)).toBe(false);
  });
});