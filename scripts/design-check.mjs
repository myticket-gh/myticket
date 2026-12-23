import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import {
  channelDelta,
  contentWindow,
  meanAbsDiff,
  pageColor,
  pageKind,
  paletteOver,
  primaryButtonColor,
  readPng,
} from "./sbs/compose.mjs";
import {
  healthy,
  installInter,
  loadFrames,
  preparePage,
  selectedFrames,
  selectedThemes,
  startServer,
  waitForServer,
} from "./sbs/browser.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frames = loadFrames(root);
const outDir = process.env.DESIGN_CHECK_OUT ?? path.join(root, "artifacts/design-check");
const approvedDir = path.join(root, "design/approved");
const calibrationPath = path.join(root, "scripts/sbs/calibration.json");
const base = process.env.SBS_BASE_URL ?? "http://127.0.0.1:3125";
const port = new URL(base).port || "80";
const calibration = JSON.parse(fs.readFileSync(calibrationPath, "utf8"));

function argValue(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return "";
  return process.argv[index + 1] ?? "";
}

function flagValue(name) {
  const prefixed = process.argv.find((arg) => arg.startsWith(`${name}=`));
  if (prefixed) return prefixed.slice(name.length + 1);
  return argValue(name);
}

function parseShard() {
  const raw = flagValue("--shard");
  if (!raw) return null;
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(raw);
  if (!match) throw new Error(`--shard must be i/n with 1 <= i <= n, got ${raw}`);
  const index = Number(match[1]);
  const total = Number(match[2]);
  if (index > total) throw new Error(`--shard index ${index} is greater than total ${total}`);
  return { index, total };
}

function plannedScreens(list, themes) {
  const screens = [];
  for (const frame of list) {
    for (const theme of themes) {
      const approvedName = theme === "dark" ? frame.dark : frame.light;
      if (!approvedName) continue;
      screens.push({ frame, theme, approvedName });
    }
  }
  return screens;
}

function shardScreens(screens, shard) {
  if (!shard) return screens;
  return screens.filter((_, index) => index % shard.total === shard.index - 1);
}

function frameClass(frame, theme) {
  return `${frame.width >= 700 ? "desktop" : "phone"}-${theme}`;
}

function maskFor(frame) {
  const mask = calibration.masks?.[frame.id];
  if (!mask) return { cssWidth: frame.width, approvedTop: 0, approvedBottom: 0, buildTop: 0, buildBottom: 0 };
  return { cssWidth: frame.width, ...mask };
}

function thresholdFor(frame, theme) {
  const own = calibration.frames?.[frame.id]?.[theme]?.threshold;
  if (typeof own === "number") return own;
  const strictest = calibration.classes?.[frameClass(frame, theme)]?.strictest;
  if (typeof strictest === "number") return strictest;
  return null;
}

function scorePalette(approved, build, mask) {
  const window = contentWindow(approved, build, mask);
  const approvedBg = pageColor(approved, window.aTop, window.rows);
  const buildBg = pageColor(window.scaled, window.bTop, window.rows);
  const backgroundDelta =
    pageKind(approvedBg) && pageKind(buildBg) ? channelDelta(approvedBg, buildBg) : null;
  const approvedBtn = primaryButtonColor(approved, window.aTop, window.rows, mask.cssWidth);
  const buildBtn = primaryButtonColor(window.scaled, window.bTop, window.rows, mask.cssWidth);
  let buttonDelta = null;
  let button = "skipped";
  if (approvedBtn && buildBtn) {
    buttonDelta = channelDelta(approvedBtn, buildBtn);
    button = "compared";
  } else if (approvedBtn || buildBtn) {
    button = "missing";
  }
  const over = paletteOver(backgroundDelta, approvedBg, buildBg) || paletteOver(buttonDelta);
  return {
    over,
    background: { approved: approvedBg, build: buildBg, delta: backgroundDelta },
    button: { state: button, approved: approvedBtn, build: buildBtn, delta: buttonDelta },
  };
}

function marginFor(runs) {
  const score = Math.max(...runs);
  const spread = score - Math.min(...runs);
  return Math.max(score * 0.1, 2, spread);
}

async function shoot(browser, frame, theme) {
  const context = await browser.newContext({ deviceScaleFactor: 2, colorScheme: theme });
  const page = await context.newPage();
  try {
    await installInter(page, root);
    await preparePage(page, frame, theme, base);
    const shotPath = path.join(outDir, `build-${frame.id}-${theme}.png`);
    await page.screenshot({ path: shotPath });
    return shotPath;
  } finally {
    await context.close();
  }
}

async function main() {
  const repeat = Math.max(1, Number(argValue("--repeat") || process.env.DESIGN_CHECK_REPEAT || "1"));
  const calibrate = process.argv.includes("--calibrate");
  const listScreens = process.argv.includes("--list-screens");
  const shard = parseShard();
  if (calibrate && shard) throw new Error("--calibrate cannot be combined with --shard");
  const chosen = selectedFrames(frames).filter((frame) => frame.light || frame.dark);
  const planned = chosen.filter((frame) => frame.planned);
  const list = chosen.filter((frame) => !frame.planned);
  const themes = selectedThemes();
  const screens = shardScreens(plannedScreens(list, themes), shard);
  if (listScreens) {
    for (const screen of screens) console.log(`${screen.frame.id}\t${screen.theme}`);
    const shardLabel = shard ? ` shard ${shard.index}/${shard.total}` : "";
    console.error(`design-check list ${screens.length} screens${shardLabel}`);
    return;
  }
  fs.mkdirSync(outDir, { recursive: true });
  for (const frame of planned) console.log(`planned skip ${frame.id}`);
  if (shard) console.log(`design-check shard ${shard.index}/${shard.total}: ${screens.length} screens`);
  if (!(await healthy(base)) && !fs.existsSync(path.join(root, ".next/BUILD_ID"))) {
    throw new Error(`No server on ${base} and no production build. Run npm run build first.`);
  }
  let child = null;
  let browser = null;
  const rows = [];
  try {
    if (!(await healthy(base))) {
      child = startServer(root, port);
      await waitForServer(base, child);
    }
    browser = await chromium.launch();
    for (const screen of screens) {
      const frame = screen.frame;
      const theme = screen.theme;
      const approvedName = screen.approvedName;
      const approvedPath = path.join(approvedDir, approvedName);
      if (!fs.existsSync(approvedPath)) {
        rows.push({ id: frame.id, theme, mae: null, error: `missing ${approvedName}` });
        console.log(`${frame.id} ${theme} missing ${approvedName}`);
        continue;
      }
      const mask = maskFor(frame);
      const limit = thresholdFor(frame, theme);
      const runs = [];
      let palette = null;
      let shotError = null;
      for (let n = 0; n < repeat; n += 1) {
        try {
          const shotPath = await shoot(browser, frame, theme);
          const approved = readPng(approvedPath);
          const shot = readPng(shotPath);
          runs.push(Number(meanAbsDiff(approved, shot, mask).toFixed(2)));
          palette = scorePalette(approved, shot, mask);
        } catch (error) {
          shotError = error instanceof Error ? error.message : String(error);
          break;
        }
      }
      if (shotError) {
        rows.push({ id: frame.id, theme, mae: null, error: shotError, mask });
        console.log(`${frame.id} ${theme} error ${shotError}`);
        continue;
      }
      const mae = Math.max(...runs);
      const overMae = limit == null ? true : mae > limit;
      const over = overMae || palette.over;
      rows.push({
        id: frame.id,
        theme,
        class: frameClass(frame, theme),
        approved: approvedName,
        mae,
        runs,
        threshold: limit,
        overMae,
        palette,
        over,
        mask,
      });
      const bg = palette.background.delta ? palette.background.delta.join(",") : "none";
      console.log(
        `${frame.id} ${theme} mae ${runs.join("/")} limit ${limit ?? "none"} palette-bg ${bg} button ${palette.button.state}${over ? " OVER" : ""}`,
      );
    }
  } finally {
    if (browser) await browser.close();
    if (child) child.kill("SIGTERM");
  }

  if (calibrate) writeCalibration(rows, repeat);

  const over = rows.filter((row) => row.over || row.error || row.threshold == null);
  const report = {
    checked: rows.length,
    over: over.length,
    planned: planned.map((frame) => frame.id),
    rows,
  };
  fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2));
  console.log(
    `design-check ${rows.length} screens, ${over.length} over, ${planned.length} planned skipped, report ${path.join(outDir, "report.json")}`,
  );
  if (!calibrate && over.length > 0) process.exit(1);
}

function writeCalibration(rows, repeat) {
  const framesOut = { ...(calibration.frames ?? {}) };
  for (const row of rows) {
    if (row.error || !row.runs || row.runs.length < repeat) continue;
    const score = Math.max(...row.runs);
    const threshold = Number((score + marginFor(row.runs)).toFixed(2));
    framesOut[row.id] = {
      ...(framesOut[row.id] ?? {}),
      [row.theme]: { runs: row.runs, score, threshold },
    };
  }
  const classes = {};
  for (const frame of frames) {
    const stored = framesOut[frame.id];
    if (!stored) continue;
    for (const theme of ["light", "dark"]) {
      const threshold = stored[theme]?.threshold;
      if (typeof threshold !== "number") continue;
      const name = frameClass(frame, theme);
      const bucket = classes[name] ?? { strictest: threshold, count: 0 };
      bucket.strictest = Math.min(bucket.strictest, threshold);
      bucket.count += 1;
      classes[name] = bucket;
    }
  }
  for (const bucket of Object.values(classes)) bucket.strictest = Number(bucket.strictest.toFixed(2));
  const next = {
    ...calibration,
    margin:
      "Per frame and theme, score is the highest of three reloads. The threshold is that score plus the larger of 10 percent, 2 points, and the spread of the three runs. A frame with no entry uses the strictest threshold of its class (phone or desktop, light or dark).",
    classes,
    frames: framesOut,
  };
  fs.writeFileSync(calibrationPath, JSON.stringify(next, null, 2));
  console.log(`wrote ${calibrationPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
