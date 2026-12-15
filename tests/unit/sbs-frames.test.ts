import fs from "node:fs";
import path from "node:path";

import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";

import { composePair, scaleToWidth } from "../../scripts/sbs/compose.mjs";

type Frame = {
  id: string;
  route: string;
  width: number;
  height: number;
  light?: string;
  dark?: string;
};

const mapPath = path.join(process.cwd(), "design/frame-map.json");
const frames = JSON.parse(fs.readFileSync(mapPath, "utf8")) as Frame[];
const legacy = JSON.parse(fs.readFileSync(path.join(process.cwd(), "scripts/sbs/frames.json"), "utf8")) as Frame[];

function solid(width: number, height: number, rgba: [number, number, number, number]) {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = rgba[0];
    png.data[i + 1] = rgba[1];
    png.data[i + 2] = rgba[2];
    png.data[i + 3] = rgba[3];
  }
  return png;
}

function pixel(png: PNG, x: number, y: number) {
  const i = (y * png.width + x) << 2;
  return [png.data[i], png.data[i + 1], png.data[i + 2], png.data[i + 3]];
}

describe("side-by-side frame map", () => {
  it("gives every frame a preview route and a real viewport", () => {
    const ids = frames.map((frame) => frame.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const frame of frames) {
      expect(frame.route.startsWith("/preview/g1/")).toBe(true);
      expect(frame.width).toBeGreaterThan(0);
      expect(frame.height).toBeGreaterThan(0);
    }
    for (const id of ["s06", "s06-dt", "s06L", "s06R", "free", "duplicate", "tk5", "tk5-dt", "w1", "w1a", "a12", "mt1", "mt2", "mt2-dt", "s07"]) {
      expect(ids).toContain(id);
    }
    expect(legacy).toEqual(frames);
    for (const frame of frames) {
      for (const file of [frame.light, frame.dark]) {
        if (!file) continue;
        expect(fs.existsSync(path.join(process.cwd(), "design/approved", file)), file).toBe(true);
      }
    }
    const driver = fs.readFileSync(path.join(process.cwd(), "scripts/sbs.mjs"), "utf8");
    const browser = fs.readFileSync(path.join(process.cwd(), "scripts/sbs/browser.mjs"), "utf8");
    expect(`${driver}\n${browser}`).not.toMatch(/sudo|fc-cache|FONTCONFIG_FILE/);
  });
});

describe("side-by-side compose", () => {
  it("scales the build to the approved width and pads instead of cropping", () => {
    const approved = solid(4, 2, [200, 0, 0, 255]);
    const build = solid(2, 2, [0, 0, 220, 255]);
    const scaled = scaleToWidth(build, approved.width);
    expect(scaled.width).toBe(4);
    expect(scaled.height).toBe(4);
    const pair = composePair(approved, build);
    expect(pair.width).toBe(4 * 2 + 12);
    expect(pair.height).toBe(4 + 28);
    expect(pixel(pair, 0, 28)).toEqual([200, 0, 0, 255]);
    expect(pixel(pair, 4 + 12, 28)).toEqual([0, 0, 220, 255]);
    expect(pixel(pair, 4 + 12, 31)).toEqual([0, 0, 220, 255]);
    expect(pixel(pair, 0, 31)).toEqual([200, 0, 0, 255]);
    expect(pixel(pair, 4, 28)).toEqual([255, 0, 255, 255]);
  });
});
