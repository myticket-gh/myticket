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

/**
 * Bands are CSS px. They are removed from each image, then the remaining
 * content is aligned at the top and scored. The prototype chrome and the live
 * header are different heights, so the same y range on both images would leave
 * the page shifted.
 */
export function contentWindow(approved, build, mask) {
  const scaled = scaleToWidth(build, approved.width);
  const cssWidth = mask?.cssWidth || approved.width;
  const scale = approved.width / cssWidth;
  const aTop = clampBand(mask?.approvedTop, scale, approved.height);
  const aBot = clampBand(mask?.approvedBottom, scale, approved.height - aTop);
  const bTop = clampBand(mask?.buildTop, scale, scaled.height);
  const bBot = clampBand(mask?.buildBottom, scale, scaled.height - bTop);
  const rows = Math.max(0, Math.min(approved.height - aTop - aBot, scaled.height - bTop - bBot));
  return { scaled, aTop, bTop, rows, width: approved.width };
}

function clampBand(cssPx, scale, limit) {
  const px = Math.max(0, Math.round((cssPx ?? 0) * scale));
  return Math.min(px, Math.max(0, limit));
}

export function meanAbsDiff(approved, build, mask) {
  const window = contentWindow(approved, build, mask);
  let total = 0;
  let count = 0;
  for (let y = 0; y < window.rows; y += 1) {
    const ay = window.aTop + y;
    const by = window.bTop + y;
    for (let x = 0; x < window.width; x += 1) {
      const ai = (ay * approved.width + x) << 2;
      const bi = (by * window.scaled.width + x) << 2;
      total += Math.abs(approved.data[ai] - window.scaled.data[bi]);
      total += Math.abs(approved.data[ai + 1] - window.scaled.data[bi + 1]);
      total += Math.abs(approved.data[ai + 2] - window.scaled.data[bi + 2]);
      count += 3;
    }
  }
  return count === 0 ? 0 : total / count;
}

function colorCounts(png, originY, rows) {
  const counts = new Map();
  let total = 0;
  const height = Math.min(png.height, originY + rows);
  for (let y = originY; y < height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const i = (y * png.width + x) << 2;
      const key = `${png.data[i]},${png.data[i + 1]},${png.data[i + 2]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      total += 1;
    }
  }
  return { counts, total };
}

/** Most common exact colour in the scored area. */
export function dominantColor(png, originY, rows) {
  const { counts } = colorCounts(png, originY, rows);
  let bestKey = "";
  let best = 0;
  for (const [key, count] of counts) {
    if (count > best) {
      best = count;
      bestKey = key;
    }
  }
  if (!bestKey) return null;
  return bestKey.split(",").map((part) => Number(part));
}

/**
 * Page background when one colour clearly leads the scored area.
 * A sheet over a scrim has two colours in a near tie, so this returns null
 * instead of flipping between them. A flat grey or cream page leads clearly.
 */
export function pageColor(png, originY, rows) {
  const { counts, total } = colorCounts(png, originY, rows);
  let bestKey = "";
  let best = 0;
  let second = 0;
  for (const [key, count] of counts) {
    if (count > best) {
      second = best;
      best = count;
      bestKey = key;
    } else if (count > second) {
      second = count;
    }
  }
  if (!bestKey || total === 0) return null;
  // A scrim nearly ties the page (pw1). Cream still leads white cards, about 1.3 to 1.
  if (best < total * 0.4 || best < second * 1.25) return null;
  return bestKey.split(",").map((part) => Number(part));
}

function colorAt(png, x, y) {
  const i = (y * png.width + x) << 2;
  return [png.data[i], png.data[i + 1], png.data[i + 2]];
}

function near(a, b, slack) {
  return Math.abs(a[0] - b[0]) <= slack && Math.abs(a[1] - b[1]) <= slack && Math.abs(a[2] - b[2]) <= slack;
}

function far(a, b) {
  return Math.abs(a[0] - b[0]) > 40 || Math.abs(a[1] - b[1]) > 40 || Math.abs(a[2] - b[2]) > 40;
}

function fillSpan(png, y, target, slack) {
  let min = -1;
  let max = -1;
  let hits = 0;
  for (let x = 0; x < png.width; x += 1) {
    if (!near(colorAt(png, x, y), target, slack)) continue;
    if (min < 0) min = x;
    max = x;
    hits += 1;
  }
  if (min < 0) return null;
  return { x: min, width: max - min + 1, hits };
}

/**
 * Primary button fill. Text sits inside the pill, so the fill is the span
 * between the first and last pixel of the button colour, not an unbroken run.
 * Light pages use a near-black pill. Dark pages use a light pill. Returns null
 * when no pill is confident.
 */
export function primaryButtonColor(png, originY, rows, cssWidth) {
  const background = dominantColor(png, originY, rows);
  if (!background) return null;
  const darkPage = background[0] + background[1] + background[2] < 180;
  const targets = darkPage
    ? [
        [255, 255, 255],
        [243, 237, 227],
      ]
    : [[17, 17, 17]];
  const scale = png.width / cssWidth;
  const minWidth = Math.round(120 * scale);
  const minHeight = Math.round(28 * scale);
  const maxHeight = Math.round(72 * scale);
  const y1 = Math.min(png.height, originY + rows);
  let best = null;
  for (const target of targets) {
    if (!far(target, background)) continue;
    let runX = 0;
    let runW = 0;
    let runY = 0;
    let runH = 0;
    const finish = () => {
      if (runH >= minHeight && runH <= maxHeight && runW >= minWidth) {
        const area = runW * runH;
        if (!best) best = { area, target, x: runX, width: runW, y: runY, height: runH };
      }
      runH = 0;
    };
    for (let y = originY; y < y1; y += 1) {
      const span = fillSpan(png, y, target, 18);
      const solid = span && span.hits >= span.width * 0.45 && span.width >= minWidth && span.width <= png.width * 0.98;
      const overlap = span && runH > 0 && Math.min(span.x + span.width, runX + runW) - Math.max(span.x, runX) > Math.min(span.width, runW) * 0.75;
      if (solid && overlap) {
        runH += 1;
      } else {
        finish();
        if (solid) {
          runX = span.x;
          runW = span.width;
          runY = y;
          runH = 1;
        }
      }
    }
    finish();
  }
  if (!best) return null;
  const samples = [];
  const y = Math.min(best.y + best.height - 1, best.y + Math.max(2, Math.round(8 * scale)));
  for (let x = best.x; x < best.x + best.width; x += 2) {
    const color = colorAt(png, x, y);
    if (near(color, best.target, 18)) samples.push(color);
  }
  if (samples.length === 0) return best.target;
  const mid = Math.floor(samples.length / 2);
  return [0, 1, 2].map((channel) => {
    const values = samples.map((color) => color[channel]).sort((a, b) => a - b);
    return values[mid];
  });
}

export function channelDelta(a, b) {
  if (!a || !b) return null;
  return [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])];
}

const PAGE_TOKEN_SHIFTS = [
  // Light page unification: approved #f7f7f7 against --bg-page #f8f8f8.
  [
    [247, 247, 247],
    [248, 248, 248],
  ],
  // Dark page unification: approved #14110e / #111111 against --bg-page #151515.
  [
    [20, 17, 14],
    [21, 21, 21],
  ],
  [
    [17, 17, 17],
    [21, 21, 21],
  ],
];

function sameRgb(left, right) {
  return Boolean(left && right && left[0] === right[0] && left[1] === right[1] && left[2] === right[2]);
}

function pageTokenShift(approved, build) {
  return PAGE_TOKEN_SHIFTS.some(
    ([from, to]) => (sameRgb(approved, from) && sameRgb(build, to)) || (sameRgb(approved, to) && sameRgb(build, from)),
  );
}

export function paletteOver(delta, approved, build) {
  if (!delta) return false;
  if (pageTokenShift(approved, build)) return false;
  return delta.some((channel) => channel > 3);
}

/** Light paper (including cream) or a dark page token. A scrim or a photo is neither. */
export function pageKind(color) {
  if (!color) return null;
  if (color.every((channel) => channel >= 230)) return "light";
  const near = (target) => color.every((channel, index) => Math.abs(channel - target[index]) <= 4);
  if (near([20, 17, 14]) || near([17, 17, 17]) || near([21, 21, 21])) return "dark";
  return null;
}
