import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const walletRoutes = new Set([
  "/preview/g1/s06",
  "/preview/g1/s06L",
  "/preview/g1/s06a",
  "/preview/g1/w1",
  "/preview/g1/w1a",
]);

const weights = [
  ["Inter-Regular.ttf", "400"],
  ["Inter-Medium.ttf", "500"],
  ["Inter-SemiBold.ttf", "600"],
  ["Inter-Bold.ttf", "700"],
  ["Inter-Bold.ttf", "800"],
];

const families = ["Inter", "Inter Home", "-apple-system", "BlinkMacSystemFont"];

export function repoRoot(fromFile) {
  return path.resolve(path.dirname(fromFile), "../..");
}

export function loadFrames(root) {
  return JSON.parse(fs.readFileSync(path.join(root, "design/frame-map.json"), "utf8"));
}

export function argValue(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return "";
  return process.argv[index + 1] ?? "";
}

export function selectedFrames(frames) {
  const raw = argValue("--ids") || process.env.SBS_ONLY || "";
  const only = new Set(raw.split(",").map((id) => id.trim()).filter(Boolean));
  return frames.filter((frame) => only.size === 0 || only.has(frame.id));
}

export function selectedThemes() {
  const raw = argValue("--themes") || "light,dark";
  const themes = raw.split(",").map((theme) => theme.trim()).filter((theme) => theme === "light" || theme === "dark");
  if (themes.length === 0) throw new Error("--themes needs light, dark, or both");
  return themes;
}

export function systemAliasCount() {
  if (!fs.existsSync("/etc/fonts/local.conf")) return null;
  const text = fs.readFileSync("/etc/fonts/local.conf", "utf8");
  return (text.match(/apple-system|BlinkMacSystemFont/g) ?? []).length;
}

export function fontFaceCss() {
  const rules = [];
  for (const family of families) {
    for (const [file, weight] of weights) {
      rules.push(
        `@font-face { font-family: "${family}"; src: url("/__sbs/${file}") format("truetype"); font-weight: ${weight}; font-style: normal; font-display: block; }`,
      );
    }
  }
  return rules.join("\n");
}

export async function installInter(page, root) {
  const dir = path.join(root, "design/fonts");
  await page.route("**/__sbs/*", (route) => {
    const name = path.basename(new URL(route.request().url()).pathname);
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) return route.abort();
    return route.fulfill({ path: file, contentType: "font/ttf" });
  });
  await page.addInitScript((css) => {
    const style = document.createElement("style");
    style.setAttribute("data-sbs-font", "inter");
    style.textContent = css;
    document.documentElement.appendChild(style);
  }, fontFaceCss());
}

export async function platformFontFamilies(page) {
  const client = await page.context().newCDPSession(page);
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const { root } = await client.send("DOM.getDocument");
  const { nodeIds } = await client.send("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: "h1, .tk-h, .cf-title, .pass-poster-title, .sc-money, p, button, a",
  });
  const names = [];
  for (const nodeId of nodeIds) {
    const platform = await client.send("CSS.getPlatformFontsForNode", { nodeId });
    for (const font of platform.fonts) {
      if (!names.includes(font.familyName)) names.push(font.familyName);
    }
  }
  return names;
}

function shotTheme(frame, theme) {
  // a6-dk is the dedicated dark reference and shares the a6 route (D-212).
  if (frame.light && frame.light === frame.dark && String(frame.light).endsWith("-dk.png")) return "dark";
  return theme;
}

export async function preparePage(page, frame, theme, base) {
  const applied = shotTheme(frame, theme);
  await page.addInitScript((value) => {
    localStorage.setItem("myticket_consent", "declined");
    localStorage.setItem("myticket-appearance", value);
    document.documentElement.setAttribute("data-theme", value);
  }, applied);
  await page.setViewportSize({ width: frame.width, height: frame.height });
  await page.emulateMedia({ colorScheme: applied });
  await page.goto(`${base}${frame.route}`, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: fontFaceCss() });
  await page.evaluate(async () => {
    const families = ["-apple-system", "BlinkMacSystemFont", "Inter Home", "Inter"];
    const weights = ["400", "500", "600", "700", "800"];
    await Promise.all(families.flatMap((family) => weights.map((weight) => document.fonts.load(`${weight} 16px "${family}"`).catch(() => []))));
    if (document.fonts?.ready) await document.fonts.ready;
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
}

export async function healthy(base) {
  try {
    const response = await fetch(`${base}/api/health`);
    return response.ok;
  } catch {
    return false;
  }
}

export function startServer(root, port) {
  const env = { ...process.env, ENVIRONMENT: "local" };
  delete env.SUPABASE_SERVICE_ROLE_KEY;
  delete env.MYTICKET_PAYSTACK_SECRET_KEY;
  delete env.TURNSTILE_SECRET_KEY;
  return spawn("npx", ["next", "start", "-p", String(port)], { cwd: root, env, stdio: "inherit" });
}

export async function waitForServer(base, child) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await healthy(base)) return;
    if (child.exitCode != null) throw new Error(`next start exited ${child.exitCode}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`timed out waiting for ${base}/api/health`);
}
