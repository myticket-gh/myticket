import AxeBuilder from "@axe-core/playwright";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { expect, test, type Page } from "@playwright/test";

import { bytesToBase64Url, decodeQrText } from "../src/lib/tickets/codec";

const phones = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 568, height: 320 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 744, height: 1133 },
  { width: 768, height: 1024 },
  { width: 820, height: 1180 },
  { width: 1024, height: 1366 },
];

const desktops = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

async function rememberConsent(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function expectPassFits(page: Page, width: number, height: number) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const plate = page.locator(".qr-plate").first();
  await expect(plate).toBeVisible();
  const look = await plate.evaluate((el) => {
    const style = getComputedStyle(el);
    const svg = el.querySelector("svg");
    const box = svg?.getBoundingClientRect();
    const paths = svg ? [...svg.querySelectorAll("path")] : [];
    return {
      background: style.backgroundColor,
      width: box?.width ?? 0,
      height: box?.height ?? 0,
      light: paths.some((path) => path.getAttribute("fill")?.toLowerCase() === "#ffffff"),
      dark: paths.some((path) => path.getAttribute("stroke")?.toLowerCase() === "#16120e"),
    };
  });
  expect(look.background).toBe("rgb(255, 255, 255)");
  const min = height <= 360 ? 96 : 120;
  expect(look.width).toBeGreaterThanOrEqual(min);
  expect(look.height).toBeGreaterThanOrEqual(min);
  expect(look.light).toBe(true);
  expect(look.dark).toBe(true);
  await expect(page.getByText("Apple Wallet")).toHaveCount(0);
  await expect(page.getByText("Google Wallet")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const title = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(title && title.y >= 0 && title.y < height).toBeTruthy();
  expect(width).toBeGreaterThan(0);
}

test.describe("ticket screens", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`example pass phones ${scheme}`, async ({ page, browserName }) => {
      test.setTimeout(300_000);
      test.skip(browserName !== "webkit", "phones and iPads run on WebKit");
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of phones) {
        await page.setViewportSize(size);
        await page.goto("/tickets/example");
        await expect(page.getByText("Example", { exact: true })).toHaveCount(0);
        await expect(page.getByRole("heading", { name: "Long Name Night" })).toBeVisible();
        await expect(page.locator(".qr-plate svg").first()).toBeVisible();
        await expect(page.getByRole("button", { name: "A".repeat(60) })).toBeVisible();
        await expectPassFits(page, size.width, size.height);
        await expectAccessible(page);
        await page.goto("/find");
        await expect(page.getByRole("heading", { name: "Find my tickets" })).toBeVisible();
        await expectAccessible(page);
      }
    });

    test(`example pass desktops ${scheme}`, async ({ page, browserName }) => {
      test.setTimeout(180_000);
      test.skip(browserName !== "chromium", "desktops run on Chromium");
      await page.emulateMedia({ colorScheme: scheme });
      for (const size of desktops) {
        await page.setViewportSize(size);
        await page.goto("/tickets/example");
        await expect(page.locator(".qr-plate svg").first()).toBeVisible();
        await expectPassFits(page, size.width, size.height);
        await expectAccessible(page);
        await page.goto("/find");
        await expectAccessible(page);
      }
    });
  }

  test("free claim shows a scannable code and no wallet button", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-listening");
    await page.getByRole("button", { name: "Claim a free ticket" }).click();
    await page.getByLabel("Name on ticket").fill("Kojo Boateng");
    await page.getByLabel("Phone", { exact: true }).fill("0200000000");
    await page.getByLabel("Type the phone number again").fill("0200000000");
    await page.getByRole("button", { name: "Claim free ticket" }).click();
    const tip = page.getByRole("dialog", { name: "Keep My Ticket one tap away" });
    await expect(tip.or(page.getByRole("heading", { name: "You're in" }))).toBeVisible();
    if (await tip.isVisible()) await tip.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
    await expect(page.getByText("Free ticket")).toBeVisible();
    await page.getByRole("link", { name: "Open my ticket" }).click();
    await expect(page.locator(".qr-plate svg")).toBeVisible();
    await expect(page.getByRole("button", { name: "Show backup code" })).toBeVisible();
    await expect(page.getByText("Apple Wallet")).toHaveCount(0);
    await page.getByRole("button", { name: "Show backup code" }).click();
    await expect(page.getByText(/Backup code/)).toBeVisible();
  });

  test("a second free claim in the same tab is a different ticket", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-listening");
    await page.getByRole("button", { name: "Claim a free ticket" }).click();
    await page.getByLabel("Name on ticket").fill("Kojo Boateng");
    await page.getByLabel("Phone", { exact: true }).fill("0241110001");
    await page.getByLabel("Type the phone number again").fill("0241110001");
    await page.getByRole("button", { name: "Claim free ticket" }).click();
    const firstTip = page.getByRole("dialog", { name: "Keep My Ticket one tap away" });
    const firstOpen = page.getByRole("link", { name: "Open my ticket" });
    await expect(firstTip.or(firstOpen)).toBeVisible();
    if (await firstTip.isVisible()) await firstTip.getByRole("button", { name: "Not now" }).click();
    await firstOpen.click();
    await expect(page.getByText("Kojo Boateng")).toBeVisible();

    await page.goto("/e/example-listening");
    await page.getByRole("button", { name: "Claim a free ticket" }).click();
    await page.getByLabel("Name on ticket").fill("Ama Mensah");
    await page.getByLabel("Phone", { exact: true }).fill("0241110002");
    await page.getByLabel("Type the phone number again").fill("0241110002");
    await page.getByRole("button", { name: "Claim free ticket" }).click();
    const secondTip = page.getByRole("dialog", { name: "Keep My Ticket one tap away" });
    const secondOpen = page.getByRole("link", { name: "Open my ticket" });
    await expect(secondTip.or(secondOpen)).toBeVisible();
    if (await secondTip.isVisible()) await secondTip.getByRole("button", { name: "Not now" }).click();
    await secondOpen.click();
    await expect(page.getByText("Ama Mensah")).toBeVisible();
    await expect(page.getByText("Kojo Boateng")).toHaveCount(0);
    await expect(page.locator(".qr-plate svg")).toBeVisible();
  });

  test("a real ticket still decodes after an offline reload", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "the offline ticket reload runs on WebKit");
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-listening");
    await page.getByRole("button", { name: "Claim a free ticket" }).click();
    await page.getByLabel("Name on ticket").fill("Efua Mensah");
    await page.getByLabel("Phone", { exact: true }).fill("0241110003");
    await page.getByLabel("Type the phone number again").fill("0241110003");
    await page.getByRole("button", { name: "Claim free ticket" }).click();
    const tip = page.getByRole("dialog", { name: "Keep My Ticket one tap away" });
    const open = page.getByRole("link", { name: "Open my ticket" });
    await expect(tip.or(open)).toBeVisible();
    if (await tip.isVisible()) await tip.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
    await page.waitForFunction(() => document.documentElement.dataset.passCached === "true");
    await open.click();
    await expect(page.locator(".qr-plate svg")).toBeVisible();
    await page.waitForFunction(() => document.documentElement.dataset.passCached === "true");
    const online = await readQrToken(page);
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Checking your payment" })).toHaveCount(0);
    await expect(page.locator(".qr-plate svg")).toBeVisible();
    expect(await readQrToken(page)).toBe(online);
    await page.context().setOffline(false);
  });

  test("a paid ticket keeps its amount and QR after an offline reload", async ({ page, browserName }) => {
    test.skip(browserName !== "webkit", "the paid offline reload runs on WebKit");
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-highlife");
    await page.getByRole("button", { name: "Get tickets" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Name on ticket").fill("Ama Mensah");
    await page.getByLabel("Phone", { exact: true }).fill("0240000000");
    await page.getByLabel("Email").fill("ama@example.test");
    await page.getByRole("button", { name: /Pay GH¢/ }).click();
    await page.getByRole("button", { name: "Mark test payment successful" }).click();
    const tip = page.getByRole("dialog", { name: "Keep My Ticket one tap away" });
    const open = page.getByRole("link", { name: "Open my ticket" });
    await expect(tip.or(open)).toBeVisible();
    if (await tip.isVisible()) await tip.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("heading", { name: "You're in, Ama." })).toBeVisible();
    await expect(page.getByText(/Paid GH¢\s*109\.64/)).toBeVisible();
    await expect(page.getByText("Free ticket")).toHaveCount(0);
    await page.waitForFunction(() => document.documentElement.dataset.passCached === "true");
    await open.click();
    await expect(page.locator(".qr-plate svg")).toBeVisible();
    await page.waitForFunction(() => document.documentElement.dataset.passCached === "true");
    const online = await readQrToken(page);
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator(".qr-plate svg")).toBeVisible();
    expect(await readQrToken(page)).toBe(online);
    await page.context().setOffline(false);
  });

  test("example pass still shows a QR with no network", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "service worker check runs on Chromium");
    await page.goto("/tickets/example");
    await expect(page.locator(".qr-plate svg").first()).toBeVisible();
    await page.waitForFunction(() => document.documentElement.dataset.passCached === "true");
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator(".qr-plate svg").first()).toBeVisible();
    await page.context().setOffline(false);
  });
});

test("a short screen does not cover the ticket QR with the privacy banner", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "short phones run on WebKit");
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("/tickets/example");
  await expect(page.locator(".qr-plate").first()).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Privacy choices" })).toHaveCount(0);
  const covered = await page.evaluate(() => {
    const qr = document.querySelector(".qr-plate")?.getBoundingClientRect();
    const banner = document.querySelector("[aria-label='Privacy choices']")?.getBoundingClientRect();
    if (!qr || !banner) return false;
    const separated = banner.bottom < qr.top || banner.top > qr.bottom || banner.right < qr.left || banner.left > qr.right;
    return !separated;
  });
  expect(covered).toBe(false);
});

async function readQrToken(page: Page): Promise<string> {
  const png = await page.locator(".qr-plate svg").first().screenshot();
  const image = PNG.sync.read(png);
  const code = jsQR(new Uint8ClampedArray(image.data), image.width, image.height);
  expect(code?.data, "the QR did not decode").toBeTruthy();
  const decoded = decodeQrText(code?.data ?? "");
  expect(decoded, "the QR was not a ticket code").not.toBeNull();
  return bytesToBase64Url(decoded!.token);
}
