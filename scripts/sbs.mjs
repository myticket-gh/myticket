import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { composePair, meanAbsDiff, readPng, writePng } from "./sbs/compose.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frames = JSON.parse(fs.readFileSync(path.join(root, "scripts/sbs/frames.json"), "utf8"));
const only = new Set(
  (process.env.SBS_ONLY ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean),
);
const outDir = process.env.SBS_OUT ?? "/cursor/stores/bot/sbs-057";
const approvedDir = process.env.SBS_APPROVED ?? "/cursor/stores/bot/approved-refs";
const base = process.env.SBS_BASE_URL ?? "http://127.0.0.1:3124";
const port = new URL(base).port || "80";

const walletRoutes = new Set(["/preview/g1/s06", "/preview/g1/s06L", "/preview/g1/s06a", "/preview/g1/w1", "/preview/g1/w1a"]);
const fontConfig = "/etc/fonts/local.conf";
const fontBackup = "/tmp/fonts-local.conf.057-before";
let fontsDirty = false;

function fontMatchCount() {
  const text = fs.readFileSync(fontConfig, "utf8");
  return (text.match(/apple-system|BlinkMacSystemFont/g) ?? []).length;
}

function stripScreenshotFonts() {
  if (process.env.SBS_FIX_FONTS === "0") return false;
  const original = fs.readFileSync(fontConfig, "utf8");
  fs.writeFileSync(fontBackup, original);
  const stripped = original.replace(/<match>[\s\S]*?<string>(?:-apple-system|BlinkMacSystemFont)<\/string>[\s\S]*?<\/match>\n?/g, "");
  const staged = "/tmp/fonts-local.conf.057-stripped";
  fs.writeFileSync(staged, stripped);
  execFileSync("sudo", ["cp", staged, fontConfig]);
  fontsDirty = true;
  execFileSync("sudo", ["fc-cache", "-f"]);
  if (fontMatchCount() !== 0) throw new Error("fontconfig still maps apple-system or BlinkMacSystemFont");
  return true;
}

function restoreScreenshotFonts() {
  if (!fontsDirty || !fs.existsSync(fontBackup)) return;
  execFileSync("sudo", ["cp", fontBackup, fontConfig]);
  execFileSync("sudo", ["fc-cache", "-f"]);
  fontsDirty = false;
  const count = fontMatchCount();
  if (count !== 2) throw new Error(`fontconfig restore left ${count} system-face matches, expected 2`);
}

function selectedFrames() {
  return frames.filter((frame) => only.size === 0 || only.has(frame.id));
}

async function healthy() {
  try {
    const response = await fetch(`${base}/api/health`);
    return response.ok;
  } catch {
    return false;
  }
}

function startServer() {
  const env = { ...process.env, ENVIRONMENT: "local" };
  delete env.SUPABASE_SERVICE_ROLE_KEY;
  delete env.MYTICKET_PAYSTACK_SECRET_KEY;
  delete env.TURNSTILE_SECRET_KEY;
  return spawn("npx", ["next", "start", "-p", port], { cwd: root, env, stdio: "inherit" });
}

async function waitForServer(child) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await healthy()) return;
    if (child.exitCode != null) throw new Error(`next start exited ${child.exitCode}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`timed out waiting for ${base}/api/health`);
}

async function shoot(page, frame, theme) {
  await page.addInitScript((value) => {
    localStorage.setItem("myticket_consent", "declined");
    localStorage.setItem("myticket-appearance", value);
    document.documentElement.setAttribute("data-theme", value);
  }, theme);
  await page.setViewportSize({ width: frame.width, height: frame.height });
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(`${base}${frame.route}`, { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].filter((img) => !img.complete).map(
        (img) => new Promise((resolve) => {
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", resolve, { once: true });
        }),
      ),
    );
  });
  const plate = page.locator(".qr-plate svg");
  if (await plate.count()) await plate.first().waitFor({ state: "visible" });
  if (frame.width >= 1024 && walletRoutes.has(frame.route)) {
    await page.getByText("Send the Wallet pass to my phone").first().waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
  }
  await page.evaluate(() => {
    document.querySelectorAll("nextjs-portal, [data-nextjs-toast], [data-next-badge-root]").forEach((node) => node.remove());
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  const client = await page.context().newCDPSession(page);
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const { root } = await client.send("DOM.getDocument");
  const { nodeId } = await client.send("DOM.querySelector", { nodeId: root.nodeId, selector: "h1" });
  const platform = nodeId
    ? await client.send("CSS.getPlatformFontsForNode", { nodeId })
    : { fonts: [] };
  const measures = await page.evaluate(() => {
    const styleOf = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const style = getComputedStyle(node);
      return {
        fontFamily: style.fontFamily,
        fontWeight: style.fontWeight,
        opacity: style.opacity,
        width: Math.round(node.getBoundingClientRect().width),
        color: style.color,
        background: style.backgroundColor,
      };
    };
    const scroll = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return {
      scroll,
      font: styleOf("h1, .cf-title, .pass-poster-title")?.fontFamily ?? styleOf("h1")?.fontFamily ?? "",
      feeWeight: styleOf(".cf-receipt-fee .sc-money")?.fontWeight ?? null,
      priceWeight: styleOf(".cf-receipt .sc-money")?.fontWeight ?? null,
      thumbOpacity: styleOf(".tk-dim .cf-thumb")?.opacity ?? null,
      column: styleOf(".tk-page")?.width ?? null,
    };
  });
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
    measures,
    platformFonts: platform.fonts.map((font) => font.familyName),
  };
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const list = selectedFrames();
  if (list.length === 0) throw new Error("SBS_ONLY matched no frames");
  if (!(await healthy()) && !fs.existsSync(path.join(root, ".next/BUILD_ID"))) {
    throw new Error("No server on " + base + " and no production build. Run npm run build first.");
  }
  let child = null;
  let browser = null;
  const shots = [];
  try {
    stripScreenshotFonts();
    if (!(await healthy())) {
      child = startServer();
      await waitForServer(child);
    }
    browser = await chromium.launch();
    for (const frame of list) {
      for (const theme of ["light", "dark"]) {
        const context = await browser.newContext({ deviceScaleFactor: 2, colorScheme: theme });
        const page = await context.newPage();
        shots.push(await shoot(page, frame, theme));
        await context.close();
      }
    }
  } finally {
    if (browser) await browser.close();
    if (child) child.kill("SIGTERM");
    restoreScreenshotFonts();
  }
  const manifest = {
    base,
    outDir,
    approvedDir,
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
