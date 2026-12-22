import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const artifactDir = "/opt/cursor/artifacts";

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function shot(page: Page, name: string) {
  mkdirSync(artifactDir, { recursive: true });
  const project = test.info().project.name;
  await page.screenshot({ path: `${artifactDir}/limits-${name}-${project}.png`, fullPage: true });
}

test.describe("sales limit screens", () => {
  test.setTimeout(180_000);

  test("s10, lm1, sp2, lr1, lr2, ad8, sp1 and the paused chat", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });

    const screens = [
      { path: "/organizer/events/e-highlife/dashboard", heading: "Highlife Night", file: "s10" },
      { path: "/organizer/events/e-paused/dashboard", heading: "Street Art Walk", file: "s10-over" },
      { path: "/organizer/limits", heading: "How limits work", file: "lm1" },
      { path: "/organizer/events/e-paused/paused", heading: "Street Art Walk", file: "sp2" },
      { path: "/organizer/events/e-paused/limit", heading: "Request a higher limit", file: "lr1" },
      { path: "/organizer/events/e-paused/limit/sent", heading: "Street Art Walk", file: "lr2" },
      { path: "/admin/limits", heading: "Limit requests", file: "ad8" },
      { path: "/e/example-paused", heading: "Street Art Walk", file: "sp1" },
      { path: "/preview/sales-paused-chat", heading: "WhatsApp", file: "wa14" },
    ];

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const viewport of [
        { width: 320, height: 720, tag: "320" },
        { width: 1280, height: 900, tag: "desktop" },
      ]) {
        await page.setViewportSize(viewport);
        for (const screen of screens) {
          await page.goto(screen.path);
          await expect(page.getByRole("heading", { level: 1, name: screen.heading })).toBeVisible();
          await expect(page.getByRole("button", { name: /join waitlist/i })).toHaveCount(0);
          await expect(page.getByRole("link", { name: /join waitlist/i })).toHaveCount(0);
          if (screen.file === "sp1") {
            await expect(page.getByRole("button", { name: "Sales paused" })).toBeDisabled();
            await expect(page.getByText("3,000")).toHaveCount(0);
            await expect(page.getByText("10,000")).toHaveCount(0);
          }
          await expectAccessible(page);
          await shot(page, `${screen.file}-${viewport.tag}-${scheme}`);
        }
      }
    }
  });

  test("sending a limit request and declining one in the admin queue", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("myticket_consent", "declined");
    });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/organizer/events/e-paused/limit");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Street Art Walk" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
    await expect(page.getByText(/reply by email/i)).toBeVisible();
    await expect(page.getByText(/whatsapp/i)).toBeVisible();

    await page.goto("/admin/limits");
    await page.getByRole("button", { name: "Decline" }).first().click();
    await expect(page.getByText("Declined. The organiser is told by email.")).toBeVisible();
    await expectAccessible(page);
  });
});
