import { expect, test } from "@playwright/test";

test.describe("date change screens", () => {
  test("md1 explains the 14-day window and stays disabled until a date and email code", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/preview/date-change");
    await expect(page.getByRole("heading", { level: 1, name: "Move to a new date" })).toBeVisible();
    await expect(page.getByText("Date changes left:")).toBeVisible();
    await expect(page.getByText("Refunds come out of the ticket money we hold for this event.")).toBeVisible();
    await expect(page.getByText(/within 14 days of today/)).toHaveCount(1);
    await expect(page.getByText("1-5 working days")).toHaveCount(0);
    await expect(page.getByText("1–5 working days")).toHaveCount(0);
    await expect(page.getByText("out of your payouts")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Move date and tell buyers" })).toBeDisabled();
  });

  test("md2 offers cancel when no date changes are left", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/date-change?left=0");
    await expect(page.getByRole("heading", { name: "No date changes left" })).toBeVisible();
    const cancel = page.getByRole("link", { name: "Cancel event" });
    const back = page.getByRole("link", { name: "Back to Manage event" });
    await expect(cancel).toBeVisible();
    await expect(back).toBeVisible();
    expect((await cancel.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((await back.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.getByText("out of your payouts")).toHaveCount(0);
  });

  test("a buyer can keep a ticket or ask for the ticket price back", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/preview/date-choice");
    await expect(page.getByRole("heading", { level: 1, name: "Keep your ticket or get the ticket price back" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Keep my ticket" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Refund this ticket" })).toBeVisible();
    await expect(page.getByText(/within 14 working days/)).toHaveCount(0);
    await expect(page.getByText(/14 days/)).toBeVisible();
    await expect(page.getByText("1-5 working days")).toHaveCount(0);
    await expect(page.getByText(/card/i)).toHaveCount(0);
  });
});
