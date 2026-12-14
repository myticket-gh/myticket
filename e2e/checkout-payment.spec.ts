import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const CHECKOUT_PREVIEW_IDS = [
  "s04",
  "s04c",
  "s04d",
  "tw1",
  "tw1-nomore",
  "tw2",
  "s04x",
  "s04h",
  "s04-debt",
  "nw2",
  "n07",
  "s05",
  "s05c",
  "s05g",
  "s05b",
  "s05-timeout",
  "s05-offline",
  "s05-otp",
  "s05-other",
  "n10",
  "m4z",
  "wo1",
  "wo2",
] as const;

const AXE = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

const SIZES = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 568, height: 320 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 744, height: 1133 },
  { width: 1133, height: 744 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
  { width: 1024, height: 1366 },
  { width: 1366, height: 1024 },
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
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function reachPay(page: Page) {
  await page.goto("/e/example-highlife");
  await page.getByRole("button", { name: "Get tickets" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: /^Pay GH¢/ })).toBeVisible();
}

async function fillBuyer(page: Page) {
  await page.getByLabel("Name on ticket").fill("Ama Mensah");
  await page.getByLabel("Phone", { exact: true }).fill("0240000000");
  await page.getByLabel("Email").fill("ama@example.test");
}

test.describe("checkout payment", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  test("closing the pay sheet returns focus to Get tickets after it unmounts", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-highlife");
    const opener = page.getByRole("button", { name: "Get tickets" });
    await opener.click();
    await page.getByRole("button", { name: "Continue" }).click();
    const layer = page.locator(".sc-layer");
    await expect(page.getByRole("dialog", { name: /Pay for/ })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(layer).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("the pay title sits beside Back and the scrim covers the header", async ({ page }) => {
    async function titleInk() {
      return page.getByRole("heading", { name: /Pay for/ }).evaluate((el) => {
        const node = el.firstChild;
        if (!node) return 0;
        const range = document.createRange();
        range.setStart(node, 0);
        range.setEnd(node, 1);
        return range.getBoundingClientRect().x;
      });
    }
    async function tabStaysInDialog() {
      const dialog = page.getByRole("dialog", { name: /Pay for/ });
      await dialog.focus();
      for (let i = 0; i < 12; i += 1) await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => Boolean(document.activeElement?.closest("[role='dialog']")));
      expect(inside).toBe(true);
    }

    // A live hold counts toward the example organiser's GH¢ 3,000 cap for 10 minutes.
    // This check only needs the sheet, so the hold stays off that meter.
    await page.route("**/api/checkout/hold", async (route) => {
      await route.fulfill({
        json: {
          ok: true,
          holdId: crypto.randomUUID(),
          orderId: crypto.randomUUID(),
          expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          buyerTotalPesewas: 10964,
        },
      });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/e/example-highlife");
    const opener = page.getByRole("button", { name: "Get tickets" });
    await opener.click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("dialog", { name: /Pay for/ })).toBeVisible();
    expect(await titleInk()).toBeGreaterThan(66);
    expect(await titleInk()).toBeLessThan(82);
    await tabStaysInDialog();
    const phoneHit = await page.evaluate(() => document.elementFromPoint(195, 24)?.classList.contains("sc-scrim") ?? false);
    expect(phoneHit).toBe(true);
    await page.mouse.click(195, 24);
    await expect(page.locator(".sc-layer")).toHaveCount(0);
    await expect(opener).toBeFocused();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => sessionStorage.clear());
    await page.goto("/e/example-highlife");
    await page.getByRole("button", { name: "Add one General" }).click();
    const deskOpener = page.locator(".ev-buy-desk");
    await deskOpener.click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("dialog", { name: /Pay for/ })).toBeVisible();
    expect(await titleInk()).toBeGreaterThan(508);
    expect(await titleInk()).toBeLessThan(534);
    await tabStaysInDialog();
    const desk = await page.evaluate(() => {
      const nav = document.querySelector(".hm-nav");
      if (!nav) return false;
      const box = nav.getBoundingClientRect();
      return document.elementFromPoint(box.left + 120, box.top + box.height / 2)?.classList.contains("sc-scrim") ?? false;
    });
    expect(desk).toBe(true);
    await page.evaluate(() => {
      const nav = document.querySelector(".hm-nav");
      if (!nav) return;
      const box = nav.getBoundingClientRect();
      const node = document.elementFromPoint(box.left + 120, box.top + box.height / 2);
      if (node instanceof HTMLElement) node.click();
    });
    await expect(page.locator(".sc-layer")).toHaveCount(0);
    await expect(deskOpener).toBeFocused();
  });

  test("desktop coupon dialogs have no Close circle", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/g1/s04c");
    await expect(page.getByRole("heading", { name: "Add a coupon" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Close" })).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/preview/g1/s04c");
    await expect(page.getByRole("heading", { name: "Add a coupon" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Close" })).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Add a coupon" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".sc-layer")).toHaveCount(0);
  });

  test("MoMo test payment reaches the confirmation page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await reachPay(page);
    await fillBuyer(page);
    await page.getByRole("button", { name: /^Pay GH¢/ }).click();
    await page.getByRole("button", { name: "Mark test payment successful" }).click();
    await expect(page).toHaveURL(/\/c\//);
    await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
  });

  test("card pay only redirects to Paystack's hosted page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/checkout/pay", async (route) => {
      await route.fulfill({
        json: {
          ok: true,
          replay: false,
          reference: "card-ref",
          amountPesewas: 10964,
          mode: "card",
          authorizationUrl: "https://checkout.paystack.com/card-ref",
        },
      });
    });
    await page.route("https://checkout.paystack.com/**", async (route) => {
      await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Paystack</title><p>hosted</p>" });
    });
    await reachPay(page);
    await fillBuyer(page);
    await page.getByRole("button", { name: "Pay by card" }).click();
    await expect(page.getByText("Opens Paystack's secure card window")).toBeVisible();
    await page.getByRole("button", { name: /^Pay GH¢/ }).click();
    await page.waitForURL((url) => url.href.startsWith("https://checkout.paystack.com/"));
    expect(page.url().startsWith("https://checkout.paystack.com/")).toBe(true);
  });

  test("a coupon can be refused and then applied", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/checkout/coupon", async (route) => {
      const body = route.request().postDataJSON() as { code?: string };
      if (body.code === "SAVE") {
        await route.fulfill({ json: { ok: true, code: "SAVE", buyerTotalPesewas: 5000 } });
        return;
      }
      await route.fulfill({ status: 422, json: { ok: false, error: "wrong" } });
    });
    await reachPay(page);
    await page.getByRole("button", { name: "Have a coupon?" }).click();
    await page.getByLabel("Coupon code").fill("NOPE");
    await page.getByRole("button", { name: "Apply coupon" }).click();
    await expect(page.getByText("We can't find that code. Check the spelling.")).toBeVisible();
    await page.getByLabel("Coupon code").fill("SAVE");
    await page.getByRole("button", { name: "Apply coupon" }).click();
    await expect(page.getByText("SAVE applied.")).toBeVisible();
    await page.getByRole("button", { name: "Use coupon" }).click();
    await expect(page.locator(".sc-pay-lines").getByText("Code SAVE")).toBeVisible();
    await expect(page.locator(".sc-pay-lines").getByText("Total after code")).toBeVisible();
    await expect(page.getByText("Tickets", { exact: true })).toHaveCount(0);
  });

  test("extend once, then the hold cannot be extended again", async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width: 390, height: 844 });
    let calls = 0;
    await page.route("**/api/checkout/extend", async (route) => {
      calls += 1;
      if (calls === 1) {
        const now = await page.evaluate(() => Date.now());
        await route.fulfill({ json: { ok: true, expiresAt: new Date(now + 90_000).toISOString() } });
        return;
      }
      await route.fulfill({ json: { ok: false, error: "already_extended" } });
    });
    await reachPay(page);
    await page.clock.fastForward(8.5 * 60 * 1000);
    await expect(page.getByRole("button", { name: "Add 5 minutes" })).toBeVisible();
    await page.getByRole("button", { name: "Add 5 minutes" }).click();
    await expect(page.getByRole("button", { name: "Add 5 minutes" })).toBeVisible();
    await page.getByRole("button", { name: "Add 5 minutes" }).click();
    await expect(page.getByText("You've already added 5 minutes once.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add 5 minutes" })).toHaveCount(0);
  });

  test("a finished hold hides Pay and Start again asks for a new hold", async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width: 390, height: 844 });
    await reachPay(page);
    const before = await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((item) => item.startsWith("myticket-key:"));
      return key ? sessionStorage.getItem(key) : null;
    });
    expect(before).toBeTruthy();
    await page.clock.fastForward(10 * 60 * 1000 + 1000);
    await expect(page.getByRole("status").filter({ hasText: "Your hold ended" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Pay GH¢/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Start again" }).click();
    await page.clock.setSystemTime(Date.now());
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("button", { name: /^Pay GH¢/ })).toBeVisible();
    const after = await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((item) => item.startsWith("myticket-key:"));
      return key ? sessionStorage.getItem(key) : null;
    });
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });

  test("a replayed Mobile Money prompt says one is already open", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/checkout/pay", async (route) => {
      await route.fulfill({
        json: { ok: true, replay: true, reference: "momo-replay", amountPesewas: 10964, mode: "paystack" },
      });
    });
    await page.route("**/api/checkout/status**", async (route) => {
      await route.fulfill({ json: { paymentStatus: "pending", orderStatus: "pending_payment" } });
    });
    await reachPay(page);
    await fillBuyer(page);
    await page.getByRole("button", { name: /^Pay GH¢/ }).click();
    await expect(page.getByText("A payment prompt is already open on your phone")).toBeVisible();
    await page.getByRole("button", { name: "OK, keep waiting" }).click();
    await expect(page.getByText("Keep this page open")).toBeVisible();
  });

  test("the Mobile Money countdown ends on still checking", async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/checkout/pay", async (route) => {
      await route.fulfill({
        json: { ok: true, replay: false, reference: "momo-wait", amountPesewas: 10964, mode: "paystack" },
      });
    });
    let statusCalls = 0;
    await page.route("**/api/checkout/status**", async (route) => {
      statusCalls += 1;
      await route.fulfill({ json: { paymentStatus: "pending", orderStatus: "pending_payment" } });
    });
    await reachPay(page);
    await fillBuyer(page);
    await page.getByRole("button", { name: /^Pay GH¢/ }).click();
    await expect(page.getByText("Keep this page open")).toBeVisible();
    await page.clock.fastForward(180_000);
    await expect(page.getByText("We haven't heard back yet")).toBeVisible();
    await expect(page.getByRole("button", { name: "Check payment status" })).toBeVisible();
    await expect.poll(async () => {
      const seen = statusCalls;
      await page.waitForTimeout(200);
      return statusCalls === seen;
    }).toBe(true);
    const whileWaiting = statusCalls;
    expect(whileWaiting).toBeGreaterThan(0);
    await page.clock.fastForward(12_000);
    await expect.poll(async () => {
      const seen = statusCalls;
      await page.waitForTimeout(200);
      return statusCalls === seen && seen === whileWaiting;
    }).toBe(true);
    await page.getByRole("button", { name: "Check payment status" }).click();
    await expect.poll(() => statusCalls).toBe(whileWaiting + 1);
  });

  test("status polling stops when the sheet closes", async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width: 390, height: 844 });
    let statusCalls = 0;
    await page.route("**/api/checkout/pay", async (route) => {
      await route.fulfill({
        json: { ok: true, replay: false, reference: "momo-close", amountPesewas: 10964, mode: "paystack" },
      });
    });
    await page.route("**/api/checkout/status**", async (route) => {
      statusCalls += 1;
      await route.fulfill({ json: { paymentStatus: "pending", orderStatus: "pending_payment" } });
    });
    await reachPay(page);
    await fillBuyer(page);
    await page.getByRole("button", { name: /^Pay GH¢/ }).click();
    await expect.poll(() => statusCalls).toBeGreaterThan(0);
    await expect.poll(async () => {
      const seen = statusCalls;
      await page.waitForTimeout(200);
      return statusCalls === seen;
    }).toBe(true);
    const openCount = statusCalls;
    await page.keyboard.press("Escape");
    await page.clock.fastForward(12_000);
    await expect.poll(async () => {
      const seen = statusCalls;
      await page.waitForTimeout(200);
      return statusCalls === seen && seen === openCount;
    }).toBe(true);
  });

  test("a full-price code asks the buyer to start again", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let payCalls = 0;
    await page.route("**/api/checkout/pay", async (route) => {
      payCalls += 1;
      await route.fulfill({ json: { ok: false, error: "use_free_claim" } });
    });
    await page.route("**/api/checkout/coupon", async (route) => {
      await route.fulfill({ json: { ok: true, code: "FREE100", buyerTotalPesewas: 0 } });
    });
    await reachPay(page);
    const before = await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((item) => item.startsWith("myticket-key:"));
      return key ? sessionStorage.getItem(key) : null;
    });
    await page.getByRole("button", { name: "Have a coupon?" }).click();
    await page.getByLabel("Coupon code").fill("FREE100");
    await page.getByRole("button", { name: "Apply coupon" }).click();
    const status = page.getByRole("status").filter({ hasText: "nothing to pay here" });
    await expect(status).toHaveText(
      "This code covers the full price, so there's nothing to pay here. Start again without the code to pay for a ticket.",
    );
    const again = page.getByRole("button", { name: "Start again" });
    await expect(again).toHaveAttribute("type", "button");
    await expect(again).toHaveClass(/sc-btn-quiet/);
    expect(await again.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole("button", { name: /^Pay GH¢/ })).toHaveCount(0);
    expect(payCalls).toBe(0);
    await again.click();
    await expect(status).toHaveCount(0);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("button", { name: /^Pay GH¢/ })).toBeVisible();
    const after = await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((item) => item.startsWith("myticket-key:"));
      return key ? sessionStorage.getItem(key) : null;
    });
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
    expect(payCalls).toBe(0);
  });

  test("a partial code shows the total the server will charge", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const charged = 5558;
    let received: number | null = null;
    await page.route("**/api/checkout/coupon", async (route) => {
      await route.fulfill({ json: { ok: true, code: "HALF50", buyer_total_pesewas: charged } });
    });
    await page.route("**/api/checkout/pay", async (route) => {
      const body = route.request().postDataJSON() as { amountPesewas?: number; buyerTotalPesewas?: number };
      received = body.amountPesewas ?? body.buyerTotalPesewas ?? charged;
      await route.fulfill({
        json: { ok: true, replay: false, reference: "half-ref", amountPesewas: received, mode: "paystack" },
      });
    });
    await page.route("**/api/checkout/status**", async (route) => {
      await route.fulfill({ json: { paymentStatus: "pending", orderStatus: "pending_payment" } });
    });
    await reachPay(page);
    await page.getByRole("button", { name: "Have a coupon?" }).click();
    await page.getByLabel("Coupon code").fill("HALF50");
    await page.getByRole("button", { name: "Apply coupon" }).click();
    await expect(page.getByText("HALF50 applied.")).toBeVisible();
    await page.getByRole("button", { name: "Use coupon" }).click();
    const pay = page.getByRole("button", { name: /^Pay GH¢/ });
    await expect(pay).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove code" })).toHaveCount(0);
    await fillBuyer(page);
    const label = (await pay.innerText()).replace(/\u00a0/g, " ");
    await pay.click();
    await expect.poll(() => received).toBe(charged);
    expect(label).toBe(`Pay GH¢ ${(charged / 100).toFixed(2)} with MoMo`);
  });

  const SNAP_BLOCK_SELECTOR = [
    ".sheet-scroll > .sc-field-error",
    ".sheet-scroll > .ck-banner",
    ".sheet-scroll > .sc-field",
    ".sheet-scroll > [role='status']",
    ".sheet-scroll > h3.ck-sec",
    ".sheet-scroll > .ck-nets",
    ".sheet-scroll > .ck-momo",
    ".sheet-scroll > button.ck-choice",
    ".sheet-scroll > .ck-total .ck-total-row",
    ".sheet-scroll > .ck-total .ck-include",
    ".sheet-scroll > .ck-total .ck-break p",
    ".sheet-scroll > .ck-total .ck-fees",
    ".sheet-scroll > .ck-total > .ck-help",
    ".sheet-scroll > .ck-ok",
    ".sheet-scroll > .ck-bad",
    ".sheet-scroll > .sc-btn-quiet",
  ].join(", ");

  async function waitForSnap(page: Page) {
    await expect
      .poll(
        async () =>
          page.evaluate((selector) => {
            const scroll = document.querySelector<HTMLElement>(".sc-checkout .sheet-scroll");
            if (!scroll || scroll.dataset.snapReady !== "true") return false;
            scroll.scrollTop = 0;
            const origin = scroll.getBoundingClientRect().top;
            const edge = scroll.clientHeight;
            const blocks = Array.from(scroll.querySelectorAll<HTMLElement>(selector)).map((el) => {
              const r = el.getBoundingClientRect();
              return { top: r.top - origin, bottom: r.bottom - origin, tag: el.className };
            });
            for (const b of blocks) {
              if (b.top < edge - 0.5 && b.bottom > edge + 0.5) return false;
            }
            const visible = blocks.filter((b) => b.bottom <= edge + 0.5);
            const last = visible[visible.length - 1];
            return !last?.tag.includes("ck-sec");
          }, SNAP_BLOCK_SELECTOR),
        { timeout: 15_000 },
      )
      .toBe(true);
  }

  test("desktop pay resting scroll does not cut through snap blocks", async ({ page }) => {
    const sizes = [
      { width: 1024, height: 600 },
      { width: 1024, height: 768 },
      { width: 1280, height: 720 },
      { width: 1280, height: 771 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
    ];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto("/preview/g1/s04");
      await waitForSnap(page);
      const snap = await page.evaluate((selector) => {
        const scroll = document.querySelector<HTMLElement>(".sc-checkout .sheet-scroll");
        if (!scroll) return { ok: false as const, reason: "missing" };
        scroll.scrollTop = 0;
        const origin = scroll.getBoundingClientRect().top;
        const edge = scroll.clientHeight;
        const blocks = Array.from(scroll.querySelectorAll<HTMLElement>(selector)).map((el) => {
          const r = el.getBoundingClientRect();
          return { top: r.top - origin, bottom: r.bottom - origin, tag: el.className };
        });
        for (const b of blocks) {
          if (b.top < edge - 0.5 && b.bottom > edge + 0.5) return { ok: false as const, edge, cut: b };
        }
        const visible = blocks.filter((b) => b.bottom <= edge + 0.5);
        const last = visible[visible.length - 1];
        if (last?.tag.includes("ck-sec")) return { ok: false as const, edge, loneHeading: true };
        return { ok: true as const, edge };
      }, SNAP_BLOCK_SELECTOR);
      expect(snap.ok, `${size.width}x${size.height} ${JSON.stringify(snap)}`).toBe(true);
    }
  });

  test("desktop pay scroll snap survives scroll and keeps the total clear of the bar", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/preview/g1/s04");
    await waitForSnap(page);
    const scroll = page.locator(".sc-checkout .sheet-scroll");
    const maxAtRest = await scroll.evaluate((el) => el.style.maxHeight);
    await scroll.evaluate((el) => {
      el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    });
    await expect.poll(async () => scroll.evaluate((el) => el.style.maxHeight)).toBe(maxAtRest);
    await expect
      .poll(async () => scroll.evaluate((el) => el.dataset.snapReady), { timeout: 15_000 })
      .toBe("true");
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const scrollEl = document.querySelector<HTMLElement>(".sheet-scroll");
            const action = document.querySelector<HTMLElement>(".sheet-action");
            const last = document.querySelector<HTMLElement>(".ck-total > .ck-help:last-of-type");
            if (!scrollEl || scrollEl.dataset.snapReady !== "true" || !action || !last) return false;
            const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
            if (scrollEl.scrollTop < maxScroll - 1) scrollEl.scrollTop = maxScroll;
            return last.getBoundingClientRect().bottom <= action.getBoundingClientRect().top + 1;
          }),
        { timeout: 15_000 },
      )
      .toBe(true);
  });

  test("desktop pay snaps total-card rows on tall viewports", async ({ page }) => {
    const sizes = [
      { width: 1280, height: 1160 },
      { width: 1440, height: 1080 },
    ];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto("/preview/g1/s04");
      await waitForSnap(page);
      const tall = await page.evaluate(() => {
        const scroll = document.querySelector<HTMLElement>(".sc-checkout .sheet-scroll");
        const panel = document.querySelector<HTMLElement>(".sc-panel.sc-checkout");
        const action = document.querySelector<HTMLElement>(".sc-checkout .sheet-action");
        if (!scroll || !panel || !action) return { ok: false as const, reason: "missing" };
        scroll.scrollTop = 0;
        const origin = scroll.getBoundingClientRect().top;
        const edge = scroll.clientHeight;
        const rows = Array.from(
          scroll.querySelectorAll<HTMLElement>(
            ".ck-total > .ck-total-row, .ck-total > .ck-include, .ck-total > .ck-break p, .ck-total > .ck-fees, .ck-total > .ck-help",
          ),
        ).map((el) => {
          const r = el.getBoundingClientRect();
          return r.bottom - origin;
        });
        const onRowEdge = rows.some((bottom) => Math.abs(bottom - edge) <= 2);
        const gapBelow = window.innerHeight - panel.getBoundingClientRect().bottom;
        const total = scroll.querySelector<HTMLElement>(".ck-total");
        const totalTop = total ? total.getBoundingClientRect().top - origin : null;
        const totalInView = totalTop != null && totalTop < edge - 8;
        return {
          ok: onRowEdge && gapBelow <= 100 && totalInView,
          edge,
          rows,
          gapBelow,
          totalInView,
          onRowEdge,
        };
      });
      expect(tall.ok, `${size.width}x${size.height} ${JSON.stringify(tall)}`).toBe(true);
    }
  });

  test("checkout pay snap stays idle after settle", async ({ page }, testInfo) => {
    test.skip(!["chromium", "webkit-iphone"].includes(testInfo.project.name));

    const sizes = [
      { width: 1280, height: 720 },
      { width: 1280, height: 1160 },
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ];

    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto("/preview/g1/s04");
      if (size.width >= 768) {
        await waitForSnap(page);
      } else {
        await expect
          .poll(async () => page.locator('.sc-checkout .sheet-scroll[data-snap-ready="true"]').count())
          .toBe(1);
      }

      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      await expect
        .poll(
          async () =>
            page.evaluate(
              () =>
                new Promise<{ styleMutations: number; applies: number }>((resolve) => {
                  const scroll = document.querySelector<HTMLElement>(".sc-checkout .sheet-scroll");
                  if (!scroll) {
                    resolve({ styleMutations: 0, applies: 0 });
                    return;
                  }
                  window.__myticketCheckoutSnapApplies = 0;
                  let styleMutations = 0;
                  const mo = new MutationObserver((records) => {
                    for (const record of records) {
                      if (record.type === "attributes" && record.attributeName === "style") styleMutations += 1;
                    }
                  });
                  mo.observe(scroll, { attributes: true, attributeFilter: ["style"] });
                  const started = performance.now();
                  const tick = () => {
                    if (performance.now() - started >= 500) {
                      mo.disconnect();
                      resolve({
                        styleMutations,
                        applies: window.__myticketCheckoutSnapApplies ?? 0,
                      });
                      return;
                    }
                    requestAnimationFrame(tick);
                  };
                  requestAnimationFrame(tick);
                }),
            ),
          { timeout: 20_000 },
        )
        .toEqual({ styleMutations: 0, applies: 0 });

      const churn = await page.evaluate(
        () =>
          new Promise<{ styleMutations: number; applies: number; rafFrames: number }>((resolve) => {
            const scroll = document.querySelector<HTMLElement>(".sc-checkout .sheet-scroll");
            if (!scroll) {
              resolve({ styleMutations: 0, applies: 0, rafFrames: 0 });
              return;
            }
            window.__myticketCheckoutSnapApplies = 0;
            let styleMutations = 0;
            const mo = new MutationObserver((records) => {
              for (const record of records) {
                if (record.type === "attributes" && record.attributeName === "style") styleMutations += 1;
              }
            });
            mo.observe(scroll, { attributes: true, attributeFilter: ["style"] });

            let rafFrames = 0;
            const started = performance.now();
            const tick = () => {
              rafFrames += 1;
              if (performance.now() - started >= 1000) {
                mo.disconnect();
                resolve({
                  styleMutations,
                  applies: window.__myticketCheckoutSnapApplies ?? 0,
                  rafFrames,
                });
                return;
              }
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
      );

      expect(churn.styleMutations, `${size.width}x${size.height} style mutations`).toBe(0);
      expect(churn.applies, `${size.width}x${size.height} applies`).toBe(0);
    }
  });

  test("desktop pay tab focus stays above the action bar after snap", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/preview/g1/s04");
    await waitForSnap(page);
    await page.getByRole("button", { name: "What's included" }).focus();
    const focusOk = await page.evaluate(() => {
      const active = document.activeElement;
      const action = document.querySelector<HTMLElement>(".sheet-action");
      if (!(active instanceof HTMLElement) || !action) return false;
      const barTop = action.getBoundingClientRect().top;
      const r = active.getBoundingClientRect();
      return r.bottom <= barTop + 1;
    });
    expect(focusOk).toBe(true);
  });

  test("Pay stays inside the panel on a short desktop window", async ({ page }) => {
    const sizes = [
      { width: 1024, height: 600 },
      { width: 1024, height: 768 },
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
      { width: 1366, height: 640 },
    ];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto("/preview/g1/s04");
      await expect(page.locator(".sc-checkout")).toHaveCSS("transform", "none");
      const pay = page.getByRole("button", { name: /^Pay GH¢/ });
      const fit = await pay.evaluate((button) => {
        const buttonBox = button.getBoundingClientRect();
        const panel = button.closest(".sc-panel");
        const panelBox = panel instanceof HTMLElement ? panel.getBoundingClientRect() : null;
        const x = Math.min(Math.max(buttonBox.left + buttonBox.width / 2, 0), window.innerWidth - 1);
        const y = Math.min(Math.max(buttonBox.top + buttonBox.height / 2, 0), window.innerHeight - 1);
        const hit = document.elementFromPoint(x, y);
        return {
          insidePanel: Boolean(
            panelBox &&
              buttonBox.top >= panelBox.top - 1 &&
              buttonBox.bottom <= panelBox.bottom + 1 &&
              buttonBox.left >= panelBox.left - 1 &&
              buttonBox.right <= panelBox.right + 1,
          ),
          insideView:
            buttonBox.top >= -1 &&
            buttonBox.bottom <= window.innerHeight + 1 &&
            buttonBox.left >= -1 &&
            buttonBox.right <= window.innerWidth + 1,
          hit: hit instanceof Element && (hit === button || button.contains(hit)),
          top: Math.round(buttonBox.top),
          bottom: Math.round(buttonBox.bottom),
          panelTop: panelBox ? Math.round(panelBox.top) : null,
          panelBottom: panelBox ? Math.round(panelBox.bottom) : null,
          view: window.innerHeight,
        };
      });
      expect(fit, `${size.width}x${size.height} ${JSON.stringify(fit)}`).toMatchObject({
        insidePanel: true,
        insideView: true,
        hit: true,
      });
    }
  });

  test("still checking is announced once without moving focus", async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/checkout/status**", async (route) => {
      await route.fulfill({
        json: {
          found: true,
          paymentStatus: "pending",
          orderStatus: "pending_payment",
          slug: "example-highlife",
          title: "Harbour Highlife",
        },
      });
    });
    await page.goto("/c/pending-ref");
    await expect(page.getByRole("heading", { name: "Checking your payment" })).toBeVisible();
    const before = await page.evaluate(() => document.activeElement?.tagName ?? "BODY");
    await page.clock.fastForward(30_000);
    const status = page.getByRole("status");
    await expect(status).toHaveText("Still checking. If you left Paystack's page before paying, no money was taken.");
    await expect(status).toHaveCount(1);
    const after = await page.evaluate(() => document.activeElement?.tagName ?? "BODY");
    expect(after).toBe(before);
  });
});

test.describe("checkout preview accessibility", () => {
  test.beforeEach(async ({ page }) => {
    await rememberConsent(page);
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`axe ${scheme}`, async ({ page }) => {
      test.setTimeout(900_000);
      await page.emulateMedia({ colorScheme: scheme });
      for (const id of CHECKOUT_PREVIEW_IDS) {
        for (const size of AXE) {
          await page.setViewportSize(size);
          const response = await page.goto(`/preview/g1/${id}`);
          expect(response?.status(), `${id} ${size.width}`).toBe(200);
          const pagePending = id === "s05" || id === "s05c" || id === "s05g";
          if (pagePending) await expect(page.locator(".ck-pending-page")).toBeVisible();
          else await expect(page.getByRole("dialog")).toBeVisible();
          await expectAccessible(page);
        }
      }
    });
  }

  test("s04 and s05 do not scroll sideways", async ({ page }) => {
    test.setTimeout(180_000);
    for (const size of SIZES) {
      await page.setViewportSize(size);
      for (const id of ["s04", "s05"] as const) {
        await page.goto(`/preview/g1/${id}`);
        if (id === "s05") await expect(page.locator(".ck-pending-page")).toBeVisible();
        else await expect(page.getByRole("dialog")).toBeVisible();
        await noHorizontalScroll(page);
      }
    }
  });

  test("reduced motion keeps the wait still and the sheet in place", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/g1/s05");
    const pending = page.locator(".ck-pending-page");
    await expect(pending).toBeVisible();
    await expect(page.locator(".sc-sheet")).toHaveCount(0);
    const motion = await pending.evaluate((node) => {
      const ring = node.querySelector(".ck-ring");
      const ringStyle = ring ? getComputedStyle(ring) : null;
      return {
        spinner: node.querySelector(".sc-spin") !== null,
        ringAnimation: ringStyle?.animationName ?? "none",
      };
    });
    expect(motion.spinner).toBe(false);
    expect(motion.ringAnimation).toBe("none");
    await expect(page.getByText(/left before the prompt expires/)).toBeVisible();
    const toast = await page.evaluate(() => {
      const node = document.createElement("div");
      node.className = "sc-toast";
      node.textContent = "Saved";
      document.body.appendChild(node);
      return getComputedStyle(node).transitionDuration;
    });
    expect(toast === "0s" || toast === "0ms").toBe(true);
  });

  for (const consent of ["dismissed", "shown"] as const) {
    for (const size of [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 1024, height: 600 },
    ]) {
      test(`pay fields clear the pay bar at ${size.width}x${size.height} consent ${consent}`, async ({ page }) => {
        test.setTimeout(60_000);
        if (consent === "shown") {
          await page.addInitScript(() => localStorage.removeItem("myticket_consent"));
        }
        await page.setViewportSize(size);
        await page.goto("/preview/g1/s04");
        if (consent === "shown") await expect(page.getByRole("dialog", { name: "Privacy choices" })).toBeVisible();
        const dialog = page.getByRole("dialog", { name: "Pay" });
        await expect(dialog).toBeVisible();
        await expect(page.locator(".sc-checkout")).toHaveCSS("transform", "none");
        const labels = ["Name on ticket", "Phone", "Email", "Have a coupon?", "MTN MoMo", "Telecel Cash", "AT Money"];
        for (const label of labels) {
          const target =
            label === "Name on ticket" || label === "Phone" || label === "Email"
              ? dialog.getByLabel(label, label === "Phone" ? { exact: true } : {})
              : dialog.getByRole("button", { name: label });
          await target.focus();
          await target.evaluate((el) => {
            const scroll = el.closest(".sheet-scroll");
            if (!(scroll instanceof HTMLElement)) return;
            const elBox = el.getBoundingClientRect();
            const sc = scroll.getBoundingClientRect();
            const delta = elBox.top - sc.top - Math.max(0, (sc.height - elBox.height) / 2);
            scroll.scrollTop += delta;
          });
          const covered = await page.evaluate(() => {
            const active = document.activeElement;
            if (!(active instanceof HTMLElement)) return "no-focus";
            const bar = document.querySelector(".sc-checkout .sheet-action");
            if (!(bar instanceof HTMLElement)) return "no-bar";
            const raw = active.getBoundingClientRect();
            const scroll = active.closest(".sheet-scroll");
            const sc = scroll instanceof HTMLElement ? scroll.getBoundingClientRect() : null;
            const top = sc ? Math.max(raw.top, sc.top) : raw.top;
            const bottom = sc ? Math.min(raw.bottom, sc.bottom) : raw.bottom;
            if (bottom - top < 24) return "clipped";
            const footer = bar.getBoundingClientRect();
            const overlaps = bottom > footer.top + 1 && top < footer.bottom && raw.right > footer.left && raw.left < footer.right;
            if (overlaps && !bar.contains(active)) return "pay-bar";
            const x = Math.min(Math.max(raw.left + raw.width / 2, 1), window.innerWidth - 2);
            const y = Math.min(Math.max(top + (bottom - top) / 2, 1), window.innerHeight - 2);
            const center = document.elementFromPoint(x, y);
            if (center && center !== active && !active.contains(center) && !center.contains(active)) {
              return `covered:${center.tagName}.${String(center.className).slice(0, 80)}`;
            }
            return "";
          });
          expect(covered, `${label} ${size.width}x${size.height} ${consent}`).toBe("");
        }
      });
    }
  }
});
