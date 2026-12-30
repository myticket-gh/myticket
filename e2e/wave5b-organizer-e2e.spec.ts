import { expect, test, type Page } from "@playwright/test";

const ORGANIZER_ROUTES = [
  "/organizer",
  "/organizer/events",
  "/organizer/events/new",
  "/organizer/events/e-highlife",
  "/organizer/events/e-highlife/edit",
  "/organizer/events/e-highlife/tickets",
  "/organizer/payouts",
  "/organizer/refunds",
  "/organizer/featured",
  "/organizer/get-paid",
];

async function expectTop(page: Page) {
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);
}

test.describe("wave 5b organizer", () => {
  test("organiser screens expose a Home link and no Kwesi greeting", async ({ page }) => {
    await page.goto("/organizer");
    await expect(page.getByRole("link", { name: "Home", exact: true }).first()).toBeVisible();
    await expect(page.getByText("Kwesi")).toHaveCount(0);
    await page.goto("/organizer/events");
    await expect(page.getByRole("link", { name: "Home", exact: true }).first()).toBeVisible();
    await page.goto("/organizer/events/new");
    await expect(page.getByRole("link", { name: "Home", exact: true }).first()).toBeVisible();
    await page.goto("/organizer/payouts");
    await expect(page.getByRole("link", { name: "Home", exact: true }).first()).toBeVisible();
  });

  test("create form can choose a city and offers poster upload", async ({ page }) => {
    await page.goto("/organizer/events/new");
    const kumasi = page.getByRole("button", { name: "Kumasi" });
    await kumasi.click();
    await expect(kumasi).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('input[name="city"]')).toHaveValue("Kumasi");
    await expect(page.locator('input[name="poster"]')).toHaveCount(1);
  });

  test("organiser loading markup has no visible loading sentence", async ({ page }) => {
    const response = await page.goto("/organizer");
    expect(response?.ok()).toBeTruthy();
    await expect(page.getByText("Loading organiser hub")).toHaveCount(0);
  });

  test("organizer pages open at the top", async ({ page }) => {
    for (const route of ORGANIZER_ROUTES) {
      const response = await page.goto(route);
      expect(response?.status(), route).toBeLessThan(400);
      await expectTop(page);
      await expect(page.getByRole("link", { name: "Home", exact: true }).first()).toBeVisible();
    }
  });

  test("Back reverses the previous organizer step and Home stays on /", async ({ page }) => {
    await page.goto("/organizer");
    await page.getByRole("link", { name: "My events" }).click();
    await expect(page).toHaveURL(/\/organizer\/events$/);
    await expectTop(page);

    const back = page.getByRole("link", { name: "Back" }).or(page.getByRole("button", { name: "Back" }));
    await expect(back.first()).toBeVisible();
    await expect(back.first()).not.toHaveAttribute("href", "/");
    await back.first().click();
    await expect(page).toHaveURL(/\/organizer\/?$/);
    await expectTop(page);

    await page.goto("/organizer/events");
    await page.goto("/organizer/events/e-highlife");
    await expectTop(page);
    const manageBack = page.getByRole("link", { name: "Back" });
    await expect(manageBack.first()).toBeVisible();
    await expect(manageBack.first()).not.toHaveAttribute("href", "/");
    await manageBack.first().click();
    await expect(page).toHaveURL(/\/organizer\/events\/?$/);
    await expectTop(page);

    await page.locator("a.og-home-link").click();
    await expect(page).toHaveURL(/\/$/);
  });
});

  test("poster, ticket types, duration, and profile avatar work", async ({ page }) => {
    await page.goto("/organizer/events/new");
    await expect(page.locator('input[name="poster"]')).toHaveAttribute("accept", "image/*");
    await expect(page.getByText("Change poster")).toBeVisible();
    const add = page.getByRole("button", { name: "+ Add a ticket type" });
    await expect(add).toBeVisible();
    await add.click();
    await expect(page.getByLabel("Ticket name")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(2);
    await expect(page.getByText(/Lasts 9 hours/)).toHaveCount(0);
    await expect(page.getByText(/Lasts 4 hours/)).toBeVisible();

    await page.goto("/organizer");
    const avatar = page.getByRole("link", { name: "Organiser profile" });
    await expect(avatar).toBeVisible();
    const box = await avatar.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await avatar.click();
    await expect(page).toHaveURL(/\/organizer\/profile/);
    await expect(page.getByLabel("Upload profile picture")).toHaveAttribute("accept", "image/*");
    await expect(page.getByRole("link", { name: "Account" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });
