import { expect, test, type Locator } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
});

test("reserve and pay each render a Turnstile widget and the server accepts the token", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/e/example-highlife");
  await page.getByRole("button", { name: "Get tickets" }).click();
  const dialog = page.getByRole("dialog");
  const reserveId = await expectWidget(dialog);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByRole("group", { name: "Pay with Mobile Money" })).toBeVisible();
  const payId = await expectWidget(dialog);
  expect(payId).not.toBe(reserveId);
  await dialog.getByLabel("Name on ticket").fill("Ama Mensah");
  await dialog.getByLabel("Phone").fill("0244000000");
  await dialog.getByLabel("Email").fill("ama@example.test");
  await dialog.getByRole("button", { name: /^Pay GH¢/ }).click();
  await expect(dialog.getByText("The bot check didn't pass")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Mark test payment successful" })).toBeVisible();
});

async function expectWidget(dialog: Locator): Promise<string | null> {
  const slot = dialog.locator(".cf-turnstile");
  await expect(slot).toBeVisible();
  const token = slot.locator("[name='cf-turnstile-response']");
  await expect.poll(async () => token.inputValue(), { timeout: 15_000 }).not.toBe("");
  expect(await token.inputValue()).not.toBe("local-turnstile-ok");
  return token.getAttribute("id");
}
