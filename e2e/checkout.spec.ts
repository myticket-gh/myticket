import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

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

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("privacy banner", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`axe ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");
      await expect(page.getByRole("dialog", { name: "Privacy choices" })).toBeVisible();
      await expectAccessible(page);
    });
  }
});

test.describe("slice 1 checkout", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  test("paid checkout on an example event", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-highlife");
    await expect(page.getByRole("heading", { name: "Highlife Night" })).toBeVisible();
    await expect(page.getByText("Example", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/GH¢\s*109\.64/).locator("visible=true").first()).toBeVisible();
    await noHorizontalScroll(page);
    await expectAccessible(page);

    await page.getByRole("button", { name: "Get tickets" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("No money has been taken so far.")).toBeVisible();
    await expect(page.getByRole("dialog").getByText(/GH¢\s*109\.64/).first()).toBeVisible();
    await page.getByLabel("Name on ticket").fill("Ama Mensah");
    await page.getByLabel("Phone", { exact: true }).fill("0240000000");
    await page.getByLabel("Email").fill("ama@example.test");
    const inputSize = await page.getByLabel("Email").evaluate((el) => getComputedStyle(el).fontSize);
    expect(inputSize).toBe("16px");
    await expectAccessible(page);

    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(page.getByText(/1 ticket held for/)).toBeVisible();

    await page.getByRole("button", { name: "Get tickets" }).click();
    await page.getByLabel("Name on ticket").fill("Ama Mensah");
    await page.getByLabel("Phone", { exact: true }).fill("0240000000");
    await page.getByLabel("Email").fill("ama@example.test");
    await page.getByRole("button", { name: /Pay GH¢/ }).click();
    await page.getByRole("button", { name: "Mark test payment successful" }).click();
    const tip = page.getByRole("dialog", { name: "Keep My Ticket one tap away" });
    await expect(tip.or(page.getByRole("heading", { name: "You're in, Ama." }))).toBeVisible();
    if (await tip.isVisible()) await tip.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("heading", { name: "You're in, Ama." })).toBeVisible();
    await expect(page.getByText(/Paid GH¢\s*109\.64/)).toBeVisible();
    await page.getByRole("link", { name: "Open my ticket" }).click();
    await expect(page.locator(".qr-plate svg")).toBeVisible();
    await expectAccessible(page);
    const card = await page.request.get("/e/example-highlife/opengraph-image");
    expect(card.status()).toBe(200);
    expect(card.headers()["content-type"] ?? "").toContain("image/png");
  });

  test("free claim", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-listening");
    await page.getByRole("button", { name: "Claim a free ticket" }).click();
    await page.getByLabel("Name on ticket").fill("Kojo Boateng");
    await page.getByLabel("Phone", { exact: true }).fill("0200000000");
    await page.getByLabel("Type the phone number again").fill("0200000000");
    await page.getByRole("button", { name: "Claim free ticket" }).click();
    await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
    await expectAccessible(page);
  });

  for (const scheme of ["light", "dark"] as const) {
    for (const width of [320, 390, 430]) {
      test(`readable ${scheme} at ${width}px`, async ({ page, browserName }) => {
        test.setTimeout(120_000);
        test.skip(browserName !== "webkit", "iPhone widths run on WebKit");
        await page.setViewportSize({ width, height: 800 });
        await page.emulateMedia({ colorScheme: scheme });
        const paths = [
          "/e/example-highlife",
          "/e/example-listening",
          "/e/example-ended",
          "/e/example-private",
          "/e/example-private?k=example-private-key",
          "/organizer",
          "/organizer/events",
          "/organizer/events/new",
          "/organizer/get-paid",
          "/organizer/events/e-highlife/sales",
          "/e/missing-event",
        ];
        for (const path of paths) {
          await page.goto(path);
          await noHorizontalScroll(page);
          await expectAccessible(page);
        }
        await page.goto("/e/example-highlife");
        await page.getByRole("button", { name: "Get tickets" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expectAccessible(page);
      });
    }
  }
});
