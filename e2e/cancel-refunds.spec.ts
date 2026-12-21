import { expect, test } from "@playwright/test";

test.describe("cancel and refund screens", () => {
  test("m14 asks the owner to type CANCEL before the event can be cancelled", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/preview/cancel-event");
    await expect(page.getByRole("heading", { level: 1, name: "Cancel event" })).toBeVisible();
    const confirm = page.getByRole("button", { name: /Cancel event and refund/ });
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Type CANCEL to confirm").fill("CANCEL");
    await expect(confirm).toBeEnabled();
    await expect(page.getByText("1-5 working days")).toHaveCount(0);
    await expect(page.getByText(/14 working days/)).toBeVisible();
  });
});
