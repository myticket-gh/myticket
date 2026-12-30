import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function dismissConsent(page: Page) {
  const essential = page.getByRole("button", { name: "Essential only" });
  try {
    await essential.waitFor({ state: "visible", timeout: 3000 });
    await essential.click();
  } catch {
    // Consent already stored for this browser context.
  }
}

const sizes = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

test.describe("wave 2 home, event map and MoMo", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://www.google.com/maps/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Map</title>" }),
    );
  });
  test("homepage nav has no gradient and the hero copy is centred", async ({ page }) => {
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto("/");
      await expect(page.locator("header.hm-nav-wrap"), `${size.width} nav background`).toHaveCSS("background-image", "none");
      const centred = await page.evaluate(() => {
        const copy = document.querySelector(".hm-hero-copy")!.getBoundingClientRect();
        const h1 = document.querySelector(".hm-hero-h")!.getBoundingClientRect();
        const deck = document.querySelector(".hm-hero-deck")!.getBoundingClientRect();
        const mid = window.innerWidth / 2;
        return {
          copy: Math.abs((copy.left + copy.right) / 2 - mid),
          h1: Math.abs((h1.left + h1.right) / 2 - mid),
          deck: Math.abs((deck.left + deck.right) / 2 - mid),
          align: getComputedStyle(document.querySelector(".hm-hero-copy")!).textAlign,
        };
      });
      expect(centred.align).toBe("center");
      expect(centred.copy, `${size.width} copy centre`).toBeLessThanOrEqual(2);
      expect(centred.h1, `${size.width} heading centre`).toBeLessThanOrEqual(2);
      expect(centred.deck, `${size.width} deck centre`).toBeLessThanOrEqual(24);
    }
  });

  test("hero deck cards are about the featured-card size, stacked, labelled by visible text, with no Featured badge", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const front = page.locator('.hm-hero-deck .hm-hero-card[data-deck-pos="0"]');
    const box = await front.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(240.5);
    expect(box!.width).toBeGreaterThanOrEqual(180);
    await expect(page.locator('.hm-hero-deck .hm-hero-card[data-deck-pos="1"]')).toHaveCount(1);
    await expect(page.locator('.hm-hero-deck .hm-hero-card[data-deck-pos="2"]')).toHaveCount(1);
    const labelled = await page.$$eval(".hm-hero-deck .hm-hero-card", (cards) => cards.filter((c) => c.hasAttribute("aria-label")).length);
    expect(labelled).toBe(0);
    await expect(page.locator(".hm-hero .hm-feat-badge")).toHaveCount(0);
    await expect(page.locator(".hm-hero")).not.toContainText("Featured");
  });

  test("city picker switches cities without moving the headline block", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissConsent(page);
    const tops: number[] = [];
    for (const city of ["Kumasi", "Tema", "Takoradi", "Accra"]) {
      await page.locator(".hm-city-btn").click();
      await page.locator("#hm-city-sheet").getByRole("button", { name: city, exact: true }).click();
      await expect(page.locator("#hm-city-name")).toHaveText(city);
      const box = await page.locator(".hm-hero-h").boundingBox();
      tops.push(Math.round(box!.y), Math.round(box!.height));
      const deckTop = await page.locator(".hm-hero-deck").boundingBox();
      tops.push(Math.round(deckTop!.y));
    }
    for (let i = 3; i < tops.length; i += 3) {
      expect(tops[i]).toBe(tops[0]);
      expect(tops[i + 1]).toBe(tops[1]);
      expect(tops[i + 2]).toBe(tops[2]);
    }
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`event page puts More like this below About and Location with no overflow (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const slug of ["example-highlife", "highlife-sundays-live"]) {
        for (const size of sizes) {
          await page.setViewportSize(size);
          await page.goto(`/e/${slug}`);
          const result = await page.evaluate(() => {
            const top = (selector: string) => {
              const node = [...document.querySelectorAll(selector)].find((el) => el.getClientRects().length > 0);
              return node ? node.getBoundingClientRect().top + window.scrollY : null;
            };
            const frame = document.querySelector<HTMLIFrameElement>(".ev-map iframe.ev-map-frame");
            return {
              about: top("#ev-about"),
              location: top("#ev-location"),
              like: top(".ev-like"),
              likeParent: document.querySelector(".ev-like")?.parentElement?.className ?? "",
              sw: document.documentElement.scrollWidth,
              cw: document.documentElement.clientWidth,
              frame: frame ? { src: frame.getAttribute("src"), loading: frame.getAttribute("loading"), w: frame.getBoundingClientRect().width } : null,
              links: [...document.querySelectorAll("a.ev-map-link")].map((a) => `${a.getAttribute("target")} ${a.getAttribute("rel")}`),
            };
          });
          const where = `${slug} ${size.width} ${scheme}`;
          expect(result.location, `${where} location`).not.toBeNull();
          expect(result.like, `${where} like`).not.toBeNull();
          if (result.about !== null) expect(result.like!, where).toBeGreaterThan(result.about);
          expect(result.like!, where).toBeGreaterThan(result.location!);
          expect(result.likeParent, where).toContain("ev-layout");
          expect(result.sw, `${where} overflow`).toBeLessThanOrEqual(result.cw);
          expect(result.frame?.src, where).toContain("https://www.google.com/maps/embed");
          expect(result.frame?.loading, where).toBe("lazy");
          expect(result.frame?.w ?? 0, where).toBeGreaterThan(200);
          for (const link of result.links) expect(link, where).toBe("_blank noopener noreferrer");
        }
      }
    });
  }

  test("MoMo network pickers select MTN, Telecel and AT", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/g1/s04");
    const nets = page.locator(".ck-net");
    await expect(nets).toHaveCount(3);
    await expect(page.locator(".ck-nets")).toHaveAttribute("role", "radiogroup");
    const choices: [number, string][] = [[1, "Telecel Cash"], [2, "AT Money"], [0, "MTN MoMo"]];
    for (const [index, label] of choices) {
      await nets.nth(index).click();
      await expect(nets.nth(index)).toHaveAttribute("aria-checked", "true");
      await expect(page.locator('.ck-net[aria-checked="true"]')).toHaveCount(1);
      await expect(page.locator(".ck-net-picked")).toHaveText(`Paying with ${label}.`);
      const box = await nets.nth(index).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const axe = await new AxeBuilder({ page }).include(".ck-nets").analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
  });
});
