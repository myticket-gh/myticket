import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { layoutSizes } from "./layout-sizes";
import { BUYER_PREVIEW_IDS } from "../src/lib/tickets/buyer-preview";

type MappedFrame = { route: string };
const mappedRoutes = JSON.parse(fs.readFileSync(path.join(process.cwd(), "design/frame-map.json"), "utf8")) as MappedFrame[];
const overflowRoutes = [
  ...new Set(mappedRoutes.map((frame) => frame.route)),
  "/",
  "/e/example-highlife",
  "/preview/g1/s04",
];

const shortDesktop = { width: 1024, height: 600 };
const phone = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };

const blackPrimaryScreens = new Set([
  "s06L",
  "s06R",
  "duplicate",
  "tk1",
  "tk2",
  "tk3",
  "tk4",
  "tk5",
  "tk6",
  "tk7",
  // Android install is a black primary on the dark sheet. UNCERTAIN against the frame; not restyled here.
  "pw1a",
  "pass-missing",
  "pass-error",
]);

const palette = new Set([
  "#000000", "#111111", "#14110e", "#16120e", "#1c1814", "#221d18", "#262626",
  "#3a1818", "#3a2e12", "#3a332b", "#3d352d", "#3fb27f", "#595959", "#5c5c5c",
  "#8c8170", "#a8a8a8", "#b8b8b8", "#d8cfc2", "#e2e2e2", "#e3e3e3", "#efefef",
  "#f0b323", "#f3d0d0", "#f3ede3", "#f7f7f7", "#fbebc4", "#ff8a63", "#ff8a80",
  "#ffffff", "#0e5a3a", "#b93a19", "#f0643e", "#6e6457", "#b3a898",
]);

type Rgb = [number, number, number, number];

function channels(input: string): Rgb | null {
  const match = input.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!match) return null;
  const alpha = match[4] === undefined ? 1 : Number(match[4]);
  return [Number(match[1]), Number(match[2]), Number(match[3]), alpha];
}

function hex(rgb: Rgb): string {
  return `#${rgb.slice(0, 3).map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

function luma(rgb: Rgb): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

async function remember(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => {
    localStorage.setItem("myticket_consent", "declined");
    localStorage.setItem("myticket-appearance", value);
    document.documentElement.setAttribute("data-theme", value);
  }, theme);
  await page.emulateMedia({ colorScheme: theme });
}

async function openPreview(page: Page, id: string, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto(`/preview/g1/${id}`);
  await expect(page.locator("[data-buyer-screen]")).toBeVisible();
}

test.describe("guardrails", () => {
  test("no horizontal scroll at the 19 buyer-pass sizes", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the width check runs on Chromium");
    test.setTimeout(900_000);
    await remember(page, "light");
    for (const size of layoutSizes) {
      expect(layoutSizes).toHaveLength(19);
      await page.setViewportSize(size);
      for (const route of overflowRoutes) {
        await page.goto(route);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${route} at ${size.width}x${size.height}`).toBeLessThanOrEqual(1);
      }
    }
  });

  test("a sticky bar does not cover the action", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the sticky check runs on Chromium");
    test.setTimeout(120_000);
    await remember(page, "light");
    for (const id of ["s06", "s06L", "s06R", "duplicate"]) {
      await openPreview(page, id, shortDesktop);
      for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
        const covered = await page.evaluate((at) => {
          const root = document.documentElement;
          const max = root.scrollHeight - window.innerHeight;
          window.scrollTo(0, Math.max(0, max * at));
          const header = document.querySelector("header.hm-nav-wrap");
          if (!header) return [];
          const band = header.getBoundingClientRect();
          if (getComputedStyle(header).position === "static" || band.bottom <= 0) return [];
          const targets = [
            ...document.querySelectorAll(".cf-actions"),
            ...document.querySelectorAll(".tk-body .cf-btn"),
          ];
          const hits: string[] = [];
          for (const node of targets) {
            const box = node.getBoundingClientRect();
            if (box.width === 0 || box.bottom <= band.bottom || box.top >= window.innerHeight) continue;
            const overlaps = box.top < band.bottom && box.left < band.right && box.right > band.left;
            if (overlaps) hits.push(`${node.className} top ${Math.round(box.top)} header ${Math.round(band.bottom)}`);
          }
          return hits;
        }, fraction);
        expect(covered, `${id} at ${fraction * 100}%`).toEqual([]);
      }
    }
  });

  test("tk1 at 1024×600 keeps the primary clear of the sticky header", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the sticky check runs on Chromium");
    // Known bug: the sticky site header covers the tk1 primary at 1024×600.
    // The header fix is held for a later batch. Do not delete this test or loosen the overlap check.
    test.fail(true, "known: sticky header covers the tk1 primary at 1024×600");
    await remember(page, "light");
    await openPreview(page, "tk1", shortDesktop);
    const covered: string[] = [];
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const hits = await page.evaluate((at) => {
        const root = document.documentElement;
        const max = root.scrollHeight - window.innerHeight;
        window.scrollTo(0, Math.max(0, max * at));
        const header = document.querySelector("header.hm-nav-wrap");
        if (!header) return [];
        const band = header.getBoundingClientRect();
        if (getComputedStyle(header).position === "static" || band.bottom <= 0) return [];
        const found: string[] = [];
        for (const node of document.querySelectorAll(".tk-body .cf-btn-primary")) {
          const box = node.getBoundingClientRect();
          if (box.width === 0 || box.bottom <= 0 || box.top >= window.innerHeight) continue;
          const overlaps = box.top < band.bottom && box.bottom > band.top && box.left < band.right && box.right > band.left;
          if (overlaps) found.push(`${Math.round(at * 100)}% top ${Math.round(box.top)} header ${Math.round(band.bottom)}`);
        }
        return found;
      }, fraction);
      covered.push(...hits);
    }
    expect(covered).toEqual([]);
  });

  test("screen colours stay on the frame palette", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the palette check runs on Chromium");
    test.setTimeout(120_000);
    const found = new Set<string>();
    for (const theme of ["light", "dark"] as const) {
      await remember(page, theme);
      for (const id of ["s06", "s06L", "s06R", "tk5", "mt1", "a12"]) {
        await openPreview(page, id, theme === "dark" ? desktop : phone);
        const colours = await page.evaluate(() => {
          const root = document.querySelector("[data-buyer-screen]");
          if (!root) return [];
          const nodes = root.querySelectorAll(".cf-page, .cf-mark, .cf-btn, .sc-money, .tk-page, .tk-row, .tk-tabs, .cf-card, .tk-note, .cf-help, .by-panel");
          const values: string[] = [];
          for (const node of nodes) {
            const style = getComputedStyle(node);
            values.push(style.color, style.backgroundColor);
          }
          return values;
        });
        for (const value of colours) {
          const rgb = channels(value);
          if (!rgb || rgb[3] < 0.99) continue;
          const colour = hex(rgb);
          found.add(colour);
          expect(palette.has(colour), `${id} ${theme} ${colour} from ${value}`).toBe(true);
        }
      }
    }
    expect(found.size).toBeGreaterThan(3);
  });

  test("dark primaries are light fills, with the frame's black exceptions", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the primary check runs on Chromium");
    test.setTimeout(180_000);
    await remember(page, "dark");
    await openPreview(page, "s06", phone);
    const secondary = await page.locator(".cf-btn-secondary").first().evaluate((node) => {
      const style = getComputedStyle(node);
      return { background: style.backgroundColor, color: style.color };
    });
    const secondaryBg = channels(secondary.background);
    const secondaryFg = channels(secondary.color);
    expect(secondaryBg && hex(secondaryBg)).toBe("#f3ede3");
    expect(secondaryFg && hex(secondaryFg)).toBe("#14110e");

    for (const id of BUYER_PREVIEW_IDS) {
      await openPreview(page, id, phone);
      const primaries = await page.locator(".cf-btn-primary").evaluateAll((nodes) =>
        nodes.map((node) => {
          const style = getComputedStyle(node);
          return { background: style.backgroundColor, color: style.color };
        }),
      );
      for (const button of primaries) {
        const bg = channels(button.background);
        const fg = channels(button.color);
        expect(bg && fg, `${id} primary`).toBeTruthy();
        if (!bg || !fg) continue;
        const black = hex(bg) === "#111111" && hex(fg) === "#ffffff";
        const light = luma(bg) >= 200 && luma(fg) <= 40;
        if (blackPrimaryScreens.has(id)) {
          expect(black || light, `${id} ${hex(bg)} on ${hex(fg)}`).toBe(true);
        } else {
          expect(light, `${id} ${hex(bg)} on ${hex(fg)}`).toBe(true);
        }
      }
    }
  });

  test("computed type, tabs, dialogs and columns match the frames", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the frame metrics run on Chromium");
    test.setTimeout(120_000);
    await remember(page, "light");

    await openPreview(page, "s06L", phone);
    const faces = await page.locator(".sc-money").evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fontFamily));
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) expect(face).not.toContain("JetBrains");

    await openPreview(page, "s06R", phone);
    const weights = await page.evaluate(() => ({
      fee: getComputedStyle(document.querySelector(".cf-receipt-fee .sc-money") as Element).fontWeight,
      price: getComputedStyle(document.querySelector(".cf-receipt .sc-money") as Element).fontWeight,
    }));
    expect(weights.fee).toBe("400");
    expect(weights.price).toBe("800");

    await openPreview(page, "tk5", phone);
    const opacity = await page.locator(".tk-dim .cf-thumb").first().evaluate((node) => getComputedStyle(node).opacity);
    expect(opacity).toBe("0.45");
    await expect(page.locator(".cf-saved-phone").first()).toBeVisible();
    await expect(page.locator(".cf-saved-device").first()).toBeHidden();

    await openPreview(page, "tk5", desktop);
    await expect(page.locator(".cf-saved-device").first()).toBeVisible();
    await expect(page.locator(".cf-saved-phone").first()).toBeHidden();
    const column = await page.locator(".tk-page").evaluate((node) => Math.round(node.getBoundingClientRect().width));
    expect(column).toBe(760);
    const tab = await page.locator(".tk-tabs").first().evaluate((track) => {
      const buttons = [...track.querySelectorAll("button")].map((button) => button.getBoundingClientRect().width);
      const inner = track.clientWidth - 8;
      return { buttons, half: inner / 2 };
    });
    expect(tab.buttons).toHaveLength(2);
    expect(Math.abs(tab.buttons[0] - tab.half)).toBeLessThan(4);
    expect(Math.abs(tab.buttons[1] - tab.half)).toBeLessThan(4);

    await openPreview(page, "s06", desktop);
    await expect(page.getByText("Send the Wallet pass to my phone").first()).toBeVisible();
    await openPreview(page, "s06", phone);
    await expect(page.getByText("Add to Apple Wallet").first()).toBeVisible();

    for (const id of ["a12", "w1"]) {
      await openPreview(page, id, { width: 1440, height: 1100 });
      const dialog = await page.evaluate(() => {
        const sheet = document.querySelector(".by-sheet");
        const panel = document.querySelector(".by-panel");
        if (!sheet || !panel) return null;
        return {
          top: getComputedStyle(sheet).paddingTop,
          width: Math.round(panel.getBoundingClientRect().width),
        };
      });
      expect(dialog, id).toEqual({ top: "150px", width: 560 });
    }

    await openPreview(page, "mt2", desktop);
    const columns = await page.locator(".mt2-grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
    expect(columns).toBeGreaterThanOrEqual(2);
  });
});
