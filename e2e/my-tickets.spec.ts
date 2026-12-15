import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function ready(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
    localStorage.setItem("myticket-appearance", "light");
    document.documentElement.setAttribute("data-theme", "light");
  });
}

async function fits(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.getByText("Example", { exact: true })).toHaveCount(0);
}

test.describe("my tickets", () => {
  test.beforeEach(async ({ page }) => {
    await ready(page);
  });

  test("preview list, past, empty, receipt and cancel dialog", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/g1/a6");
    await expect(page.getByRole("heading", { name: "My tickets" })).toBeVisible();
    await expect(page.getByText("Accra Sunset Sessions").first()).toBeVisible();
    await expect(page.getByText("Ready offline on").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Open ticket/ }).first()).toBeVisible();
    await page.getByRole("link", { name: "Past" }).click();
    await expect(page).toHaveURL(/\/preview\/g1\/a7/);
    await expect(page.getByText("Laugh Out Loud Accra")).toBeVisible();
    await expect(page.getByText("Ticket price refunded")).toBeVisible();
    await expect(page.getByText("Fees (")).toBeVisible();

    await page.goto("/preview/g1/es1");
    await expect(page.getByRole("heading", { name: "No tickets yet" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Find events" })).toHaveAttribute("href", "/search");
    await expect(page.getByRole("link", { name: "Find my tickets" })).toHaveAttribute("href", "/find");

    await page.goto("/preview/g1/sk3");
    await expect(page.getByText("Loading tickets")).toBeAttached();
    await expect(page.getByText(/Tickets saved on/)).toBeVisible();

    await page.goto("/preview/g1/rc1");
    await expect(page.getByRole("heading", { name: "Receipt" })).toBeVisible();
    await expect(page.getByText("MT-2026-114382")).toBeVisible();
    await expect(page.getByText("Booking fee (6%")).toBeVisible();
    await expect(page.getByText("Payment fee (1.95%)")).toBeVisible();
    await expect(page.getByRole("link", { name: "Download PDF" }).first()).toBeVisible();

    await page.goto("/preview/g1/b7");
    await expect(page.getByRole("dialog", { name: "Give up your spot?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel my registration" })).toBeVisible();
    await page.getByRole("button", { name: "Keep my ticket" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Your ticket" })).toBeVisible();
    await fits(page);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });

  test("live sample routes stay inside the viewport", async ({ page }) => {
    for (const box of [
      { width: 320, height: 700 },
      { width: 390, height: 844 },
      { width: 1024, height: 600 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(box);
      await page.goto("/tickets");
      await expect(page.getByText("Accra Sunset Sessions").first()).toBeVisible();
      await fits(page);
      if (box.width >= 1024) {
        const header = await page.locator("header.hm-nav-wrap").boundingBox();
        const title = await page.getByRole("heading", { level: 1 }).boundingBox();
        expect(header && title && title.y >= header.y + header.height - 1).toBeTruthy();
        const transfer = page.getByRole("link", { name: "Transfer" });
        await transfer.scrollIntoViewIfNeeded();
        await expect(transfer).toBeVisible();
        await expect(transfer).toHaveAttribute("href", "/tickets/sunset_sessions/transfer");
        const wallet = page.getByRole("link", { name: "Send the Wallet pass to my phone" });
        await wallet.scrollIntoViewIfNeeded();
        await expect(wallet).toBeVisible();
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/tickets/past");
    await expect(page.getByText("NOVEMBER 2026")).toBeVisible();
    await page.goto("/tickets/k8Rz2QvX7m/receipt");
    await expect(page.getByText("Laugh Out Loud Ltd")).toBeVisible();
    await page.goto("/c/free_carols/ticket?cancel=1");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.goto("/tickets?sample=empty");
    await expect(page.getByRole("heading", { name: "No tickets yet" })).toBeVisible();
    await page.goto("/tickets?sample=loading");
    await expect(page.getByText(/Tickets saved on this phone/)).toBeVisible();
  });
});
