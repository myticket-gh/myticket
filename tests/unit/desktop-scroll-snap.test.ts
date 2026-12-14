import { describe, expect, it } from "vitest";

import { pickSnapContentEdge, type SnapBlockRect } from "@/lib/checkout/desktop-scroll-snap";

const blocks: SnapBlockRect[] = [
  { top: 0, bottom: 80 },
  { top: 88, bottom: 130 },
  { top: 138, bottom: 200 },
];

describe("pickSnapContentEdge", () => {
  it("clears override when content fits", () => {
    expect(pickSnapContentEdge(blocks, 150, true)).toBeNull();
  });

  it("clears when the bar sits in a gap between blocks", () => {
    expect(pickSnapContentEdge(blocks, 135, false)).toBeNull();
  });

  it("snaps to the previous block bottom when the bar cuts a block", () => {
    expect(pickSnapContentEdge(blocks, 150, false)).toBe(130);
    expect(pickSnapContentEdge(blocks, 100, false)).toBe(80);
  });

  it("clears when the bar is below the last block", () => {
    expect(pickSnapContentEdge(blocks, 210, false)).toBeNull();
  });
});