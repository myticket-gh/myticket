import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { meanAbsDiff, readPng } from "./sbs/compose.mjs";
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
const base = process.env.SBS_BASE_URL ?? "http://127.0.0.1:3125";
const port = new URL(base).port || "80";
const calibration = JSON.parse(fs.readFileSync(path.join(root, "scripts/sbs/calibration.json"), "utf8"));
const maxMeanAbs = Number(process.env.DESIGN_CHECK_MAX ?? calibration.maxMeanAbs);

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const list = selectedFrames(frames).filter((frame) => frame.light || frame.dark);
  const themes = selectedThemes();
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
    for (const frame of list) {
      for (const theme of themes) {
        const approvedName = theme === "dark" ? frame.dark : frame.light;
        if (!approvedName) continue;
        const approvedPath = path.join(approvedDir, approvedName);
        if (!fs.existsSync(approvedPath)) {
          rows.push({ id: frame.id, theme, mae: null, error: `missing ${approvedName}` });
          continue;
        }
        const context = await browser.newContext({ deviceScaleFactor: 2, colorScheme: theme });
        const page = await context.newPage();
        await installInter(page, root);
        await preparePage(page, frame, theme, base);
        const shotPath = path.join(outDir, `build-${frame.id}-${theme}.png`);
        await page.screenshot({ path: shotPath });
        await context.close();
        const mae = Number(meanAbsDiff(readPng(approvedPath), readPng(shotPath)).toFixed(2));
        rows.push({ id: frame.id, theme, approved: approvedName, mae, over: mae > maxMeanAbs });
        console.log(`${frame.id} ${theme} mae ${mae}`);
      }
    }
  } finally {
    if (browser) await browser.close();
    if (child) child.kill("SIGTERM");
  }
  const over = rows.filter((row) => row.over || row.error);
  const report = {
    maxMeanAbs,
    checked: rows.length,
    over: over.length,
    rows,
  };
  fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2));
  console.log(`design-check ${rows.length} screens, ${over.length} over ${maxMeanAbs}, report ${path.join(outDir, "report.json")}`);
  if (over.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
