import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { composePair, meanAbsDiff, readPng, writePng } from "./sbs/compose.mjs";
import {
  healthy,
  installInter,
  loadFrames,
  platformFontFamilies,
  preparePage,
  selectedFrames,
  selectedThemes,
  startServer,
  systemAliasCount,
  waitForServer,
} from "./sbs/browser.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frames = loadFrames(root);
const outDir = process.env.SBS_OUT ?? path.join(root, "artifacts/sbs");
const approvedDir = path.join(root, "design/approved");
const base = process.env.SBS_BASE_URL ?? "http://127.0.0.1:3124";
const port = new URL(base).port || "80";

async function shoot(page, frame, theme) {
  await preparePage(page, frame, theme, base);
  const families = await platformFontFamilies(page);
  if (!families.some((name) => name === "Inter" || name.startsWith("Inter "))) {
    throw new Error(`${frame.id} ${theme} platform font was ${families.join(", ") || "empty"}, expected Inter`);
  }
  const viewportName = `build-${frame.id}-${frame.width}x${frame.height}-${theme}.png`;
  const viewportPath = path.join(outDir, viewportName);
  await page.screenshot({ path: viewportPath });
  const taller = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 2);
  let fullName = null;
  if (taller) {
    fullName = `full-${frame.id}-${theme}.png`;
    await page.screenshot({ path: path.join(outDir, fullName), fullPage: true });
  }
  const approvedName = theme === "dark" ? frame.dark : frame.light;
  const approvedPath = approvedName ? path.join(approvedDir, approvedName) : "";
  let sbsName = null;
  let overlapMae = null;
  if (approvedPath && fs.existsSync(approvedPath)) {
    const approved = readPng(approvedPath);
    const build = readPng(viewportPath);
    sbsName = `sbs-${frame.id}-${theme}.png`;
    writePng(path.join(outDir, sbsName), composePair(approved, build));
    overlapMae = Number(meanAbsDiff(approved, build).toFixed(2));
  }
  return {
    id: frame.id,
    theme,
    route: frame.route,
    viewport: `${frame.width}x${frame.height}`,
    build: viewportName,
    full: fullName,
    sbs: sbsName,
    approved: approvedPath && fs.existsSync(approvedPath) ? approvedName : null,
    overlapMae,
    platformFonts: families,
  };
}

async function main() {
  const before = systemAliasCount();
  fs.mkdirSync(outDir, { recursive: true });
  const list = selectedFrames(frames);
  const themes = selectedThemes();
  if (list.length === 0) throw new Error("no frames matched --ids");
  if (!(await healthy(base)) && !fs.existsSync(path.join(root, ".next/BUILD_ID"))) {
    throw new Error(`No server on ${base} and no production build. Run npm run build first.`);
  }
  let child = null;
  let browser = null;
  const shots = [];
  try {
    if (!(await healthy(base))) {
      child = startServer(root, port);
      await waitForServer(base, child);
    }
    browser = await chromium.launch();
    for (const frame of list) {
      for (const theme of themes) {
        const context = await browser.newContext({ deviceScaleFactor: 2, colorScheme: theme });
        const page = await context.newPage();
        await installInter(page, root);
        shots.push(await shoot(page, frame, theme));
        await context.close();
      }
    }
  } finally {
    if (browser) await browser.close();
    if (child) child.kill("SIGTERM");
    const after = systemAliasCount();
    if (after !== before) throw new Error(`/etc/fonts/local.conf alias count changed from ${before} to ${after}`);
  }
  const manifest = {
    base,
    outDir,
    approvedDir: "design/approved",
    fontconfigEdits: 0,
    systemAliasCount: systemAliasCount(),
    shots,
  };
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  const joined = shots.filter((shot) => shot.sbs).length;
  console.log(`wrote ${shots.length} shots, ${joined} side-by-sides, to ${outDir}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
