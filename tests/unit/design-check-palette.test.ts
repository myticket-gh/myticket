import { describe, expect, it } from "vitest";

import { channelDelta, pageColor, pageKind, paletteOver, primaryButtonColor } from "../../scripts/sbs/compose.mjs";

function solid(width: number, height: number, color: [number, number, number]) {
  const data = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = color[0];
    data[i * 4 + 1] = color[1];
    data[i * 4 + 2] = color[2];
  }
  return { width, height, data };
}

function paint(
  png: { width: number; height: number; data: Buffer },
  x: number,
  y: number,
  width: number,
  height: number,
  color: [number, number, number],
) {
  for (let row = y; row < y + height; row += 1) {
    for (let col = x; col < x + width; col += 1) {
      const i = (row * png.width + col) << 2;
      png.data[i] = color[0];
      png.data[i + 1] = color[1];
      png.data[i + 2] = color[2];
    }
  }
}

describe("design-check palette", () => {
  it("fails cream against the neutral grey page and passes an equal grey", () => {
    const grey = [247, 247, 247] as [number, number, number];
    const cream = [247, 242, 234] as [number, number, number];
    expect(paletteOver(channelDelta(grey, cream))).toBe(true);
    expect(channelDelta(grey, cream)).toEqual([0, 5, 13]);
    expect(paletteOver(channelDelta(grey, grey))).toBe(false);
    expect(paletteOver(channelDelta(grey, [246, 248, 249]))).toBe(false);
  });

  it("reads the page background and the primary pill from the scored window", () => {
    const page = solid(400, 160, [247, 247, 247]);
    paint(page, 40, 40, 280, 64, [17, 17, 17]);
    expect(pageColor(page, 0, page.height)).toEqual([247, 247, 247]);
    expect(primaryButtonColor(page, 0, page.height, 200)).toEqual([17, 17, 17]);

    const cream = solid(80, 40, [247, 242, 234]);
    expect(pageColor(cream, 0, cream.height)).toEqual([247, 242, 234]);
    expect(paletteOver(channelDelta(pageColor(page, 0, page.height), pageColor(cream, 0, cream.height)))).toBe(true);
  });

  it("does not treat a near tie between a scrim and the page as the background", () => {
    const mixed = solid(40, 40, [247, 247, 247]);
    paint(mixed, 0, 0, 40, 18, [140, 138, 136]);
    expect(pageColor(mixed, 0, mixed.height)).toBeNull();
  });

  it("treats cream and grey as page colours and ignores a scrim", () => {
    expect(pageKind([247, 247, 247])).toBe("light");
    expect(pageKind([248, 248, 248])).toBe("light");
    expect(pageKind([247, 242, 234])).toBe("light");
    expect(pageKind([20, 17, 14])).toBe("dark");
    expect(pageKind([21, 21, 21])).toBe("dark");
    expect(pageKind([140, 138, 136])).toBeNull();
    expect(pageKind([8, 6, 5])).toBeNull();
  });

  it("allows the unified --bg-page token shift and still fails cream", () => {
    const oldLight = [247, 247, 247] as [number, number, number];
    const newLight = [248, 248, 248] as [number, number, number];
    const oldDark = [20, 17, 14] as [number, number, number];
    const newDark = [21, 21, 21] as [number, number, number];
    const cream = [247, 242, 234] as [number, number, number];
    expect(paletteOver(channelDelta(oldLight, newLight), oldLight, newLight)).toBe(false);
    expect(paletteOver(channelDelta(oldDark, newDark), oldDark, newDark)).toBe(false);
    expect(paletteOver(channelDelta(oldLight, cream), oldLight, cream)).toBe(true);
  });
});
