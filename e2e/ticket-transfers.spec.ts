import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const SAMPLE_REFERENCE = "k8Rz2QvX7m";
const CLAIM_TOKEN = "preview";
const QUERY_SECRET = "abcdEFGHijklMNOP";
const FRIEND_CONTACT = "kofi.darko@gmail.com";

async function rememberConsent(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("myticket_consent", "declined");
  });
}

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/.+/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

function expectNoSecretQuery(page: Page) {
  const url = new URL(page.url());
  expect(url.searchParams.has("token"), page.url()).toBe(false);
  expect(url.searchParams.has("code"), page.url()).toBe(false);
  expect(page.url()).not.toContain(QUERY_SECRET);
}

async function fillClaimCode(page: Page, code: string) {
  for (const [index, digit] of [...code].entries()) {
    await page.getByLabel(`Digit ${index + 1}`).fill(digit);
  }
}

test.describe("ticket transfers and claim", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  test("transfer UI submits contact, confirm, and sent confirmation", async ({ page }) => {
    await page.goto(`/tickets/${SAMPLE_REFERENCE}/transfer`);
    await expect(page.getByRole("heading", { name: "Transfer ticket" })).toBeVisible();
    await expect(page.getByText("Accra Sunset Sessions")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/tickets/${SAMPLE_REFERENCE}/transfer`);
    expectNoSecretQuery(page);
    await expectAccessible(page);

    await page.getByLabel("Friend's email or phone").fill(FRIEND_CONTACT);
    await page.getByRole("button", { name: "Continue" }).click();
    const confirm = page.getByRole("dialog", { name: `Transfer to ${FRIEND_CONTACT}?` });
    await expect(confirm).toBeVisible();
    expectNoSecretQuery(page);
    await expectAccessible(page);

    await confirm.getByRole("button", { name: "Transfer ticket" }).click();
    await expect(page.getByRole("heading", { name: "Ticket sent to Kofi." })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/tickets/${SAMPLE_REFERENCE}/transfer/sent`);
    expectNoSecretQuery(page);
    await expectAccessible(page);
  });

  test("claim UI starts the claim and submits the code step", async ({ page }) => {
    await page.goto(`/claim/${CLAIM_TOKEN}`);
    await expect(page.getByRole("heading", { name: "Ama sent you a ticket." })).toBeVisible();
    await expect(page.getByLabel("Your name")).toBeVisible();
    await expect(page.getByLabel("Claim with")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/claim/${CLAIM_TOKEN}`);
    expectNoSecretQuery(page);
    await expectAccessible(page);

    await page.getByLabel("Your name").fill("Kofi Darko");
    await page.getByRole("button", { name: "Claim ticket" }).click();
    await expect(page.getByRole("heading", { name: "Claim ticket" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/claim/${CLAIM_TOKEN}/code`);
    expectNoSecretQuery(page);
    await expectAccessible(page);

    await fillClaimCode(page, "719053");
    await page.getByRole("button", { name: "Claim ticket" }).click();
    await expect(page.getByText("No code was sent. Email and WhatsApp are not connected.")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/claim/${CLAIM_TOKEN}/code`);
    expectNoSecretQuery(page);
    await expectAccessible(page);
  });

  test("GET /api/tickets/pass rejects query-string bearer tokens", async ({ request }) => {
    const response = await request.get(`/api/tickets/pass?token=${QUERY_SECRET}&reference=${SAMPLE_REFERENCE}`, {
      maxRedirects: 0,
      failOnStatusCode: false,
    });
    expect(response.status()).toBe(405);
    expect(response.headers()["allow"]).toMatch(/POST/i);
    expect(response.headers()["location"]).toBeUndefined();
    const body = (await response.json()) as { found?: boolean; privateKey?: string };
    expect(body.found).toBe(false);
    expect(body.privateKey).toBeUndefined();
  });

  test("opening a ticket never puts the pass secret on the query string", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-listening");
    await page.getByRole("button", { name: "Claim a free ticket" }).click();
    await page.getByLabel("Name on ticket").fill("Kojo Boateng");
    await page.getByLabel("Phone", { exact: true }).fill("0200000099");
    await page.getByLabel("Type the phone number again").fill("0200000099");
    await page.getByRole("button", { name: "Claim free ticket" }).click();
    const tip = page.getByRole("dialog", { name: "Keep My Ticket one tap away" });
    await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
    if (await tip.isVisible()) await tip.getByRole("button", { name: "Not now" }).click();
    await page.getByRole("link", { name: "Open my ticket" }).click();
    await expect(page.locator(".qr-plate svg")).toBeVisible();
    const ticketUrl = new URL(page.url());
    expect(ticketUrl.pathname.startsWith("/tickets/") || /^\/c\/[^/]+\/ticket$/.test(ticketUrl.pathname)).toBe(true);
    expect(ticketUrl.search, page.url()).toBe("");
    expectNoSecretQuery(page);
    await expectAccessible(page);

    const parts = ticketUrl.pathname.split("/").filter(Boolean);
    const reference = parts[0] === "c" || parts[0] === "tickets" ? parts[1] : "";
    expect(reference).toBeTruthy();
    const passResponse = await page.request.post("/api/tickets/pass", {
      data: { reference },
    });
    expect(passResponse.ok()).toBeTruthy();
    const setCookie = passResponse.headers()["set-cookie"] ?? "";
    expect(setCookie).toMatch(/mt_pass_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(passResponse.url()).not.toContain("token=");
    expect(passResponse.url()).not.toContain("?");
  });
});
