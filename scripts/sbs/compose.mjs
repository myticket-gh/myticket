import fs from "node:fs";

import { PNG } from "pngjs";

const CAPTION = 28;
const GUTTER = 12;
const MAGENTA = [255, 0, 255, 255];

const GLYPHS = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "01010", "01010", "00100"],
};

export function readPng(path) {
  return PNG.sync.read(fs.readFileSync(path));
}

export function writePng(path, png) {
  fs.writeFileSync(path, PNG.sync.write(png));
}

export function scaleToWidth(src, width) {
  const height = Math.max(1, Math.round((src.height * width) / src.width));
  const out = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    const sy = Math.min(src.height - 1, Math.floor((y * src.height) / height));
    for (let x = 0; x < width; x += 1) {
      const sx = Math.min(src.width - 1, Math.floor((x * src.width) / width));
      copyPixel(src, sx, sy, out, x, y);
    }
  }
  return out;
}

function copyPixel(src, sx, sy, dest, dx, dy) {
  const si = (sy * src.width + sx) << 2;
  const di = (dy * dest.width + dx) << 2;
  dest.data[di] = src.data[si];
  dest.data[di + 1] = src.data[si + 1];
  dest.data[di + 2] = src.data[si + 2];
  dest.data[di + 3] = src.data[si + 3];
}

function fill(png, x, y, w, h, rgba) {
  const x1 = Math.max(0, x);
  const y1 = Math.max(0, y);
  const x2 = Math.min(png.width, x + w);
  const y2 = Math.min(png.height, y + h);
  for (let yy = y1; yy < y2; yy += 1) {
    for (let xx = x1; xx < x2; xx += 1) {
      const i = (yy * png.width + xx) << 2;
      png.data[i] = rgba[0];
      png.data[i + 1] = rgba[1];
      png.data[i + 2] = rgba[2];
      png.data[i + 3] = rgba[3];
    }
  }
}

function drawLabel(png, text, originX, bandWidth) {
  const scale = 2;
  const glyphW = 5 * scale + scale;
  const total = text.length * glyphW - scale;
  let cursor = originX + Math.max(4, Math.floor((bandWidth - total) / 2));
  const top = 6;
  for (const ch of text) {
    const rows = GLYPHS[ch];
    if (!rows) continue;
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx += 1) {
        if (row[rx] !== "1") continue;
        fill(png, cursor + rx * scale, top + ry * scale, scale, scale, [255, 255, 255, 255]);
      }
    });
    cursor += glyphW;
  }
}

function bottomLeft(png) {
  const i = ((png.height - 1) * png.width) << 2;
  return [png.data[i], png.data[i + 1], png.data[i + 2], 255];
}

/** Scale the build to the approved width, pad both halves to one height, and caption them. Does not crop. */
export function composePair(approved, build) {
  const scaled = scaleToWidth(build, approved.width);
  const bodyH = Math.max(approved.height, scaled.height);
  const width = approved.width * 2 + GUTTER;
  const height = bodyH + CAPTION;
  const out = new PNG({ width, height });
  const pad = bottomLeft(approved);
  fill(out, 0, 0, width, height, pad);
  fill(out, 0, 0, approved.width, CAPTION, [17, 17, 17, 255]);
  fill(out, approved.width + GUTTER, 0, approved.width, CAPTION, [17, 17, 17, 255]);
  fill(out, approved.width, 0, GUTTER, height, MAGENTA);
  blit(out, approved, 0, CAPTION);
  blit(out, scaled, approved.width + GUTTER, CAPTION);
  drawLabel(out, "APPROVED", 0, approved.width);
  drawLabel(out, "BUILD", approved.width + GUTTER, approved.width);
  return out;
}

function blit(dest, src, dx, dy) {
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      copyPixel(src, x, y, dest, dx + x, dy + y);
    }
  }
}

export function meanAbsDiff(approved, build) {
  const scaled = scaleToWidth(build, approved.width);
  const rows = Math.min(approved.height, scaled.height);
  let total = 0;
  let count = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < approved.width; x += 1) {
      const ai = (y * approved.width + x) << 2;
      const bi = (y * scaled.width + x) << 2;
      total += Math.abs(approved.data[ai] - scaled.data[bi]);
      total += Math.abs(approved.data[ai + 1] - scaled.data[bi + 1]);
      total += Math.abs(approved.data[ai + 2] - scaled.data[bi + 2]);
      count += 3;
    }
  }
  return count === 0 ? 0 : total / count;
}
