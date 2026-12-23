import { describe, expect, it } from "vitest";

import { listingCatalog } from "@/lib/discover/catalog";
import { allInPesewas } from "@/lib/discover/format";
import { displayEventFromSeed } from "@/lib/events/display";
import { buildHome, loadExampleEvents } from "@/lib/events/home";
import { selectRelated } from "@/lib/events/related";
import { quoteOrder } from "@/lib/fees/quote";

const NOW = new Date("2026-12-16T12:00:00.000Z");

describe("listed buyer prices", () => {
  it("shows the same fee-inclusive Highlife Sundays price on home and discover", () => {
    const home = buildHome(NOW).events.find((event) => event.id === "highlife-sundays");
    const listed = listingCatalog(NOW).find((event) => event.id === "highlife-sundays");
    const buyer = allInPesewas(10000);
    expect(buyer).toBe(10964);
    expect(home?.priceLabel).toBe(listed?.priceLabel);
    expect(home?.priceLabel).toBe("From GH¢\u00a0109.64");
    expect(listed?.pricePesewas).toBe(buyer);
  });

  it("keeps Accra Food and Wine Festival in pesewas and quotes the all-in total", () => {
    const seedFace = 1_250_000;
    const quoted = quoteOrder([{ unitPricePesewas: seedFace, quantity: 1, admitsCount: 1 }]).buyerTotalPesewas;
    expect(quoted).toBe(1_351_504);
    const home = loadExampleEvents(NOW).find((event) => event.id === "food");
    const listed = listingCatalog(NOW).find((event) => event.id === "food");
    expect(home?.pricePesewas).toBe(seedFace);
    expect(listed?.pricePesewas).toBe(quoted);
    expect(home?.priceLabel).toBe(listed?.priceLabel);
    expect(listed?.priceLabel).toBe("From GH¢\u00a013,515.04");
  });

  it("shows the same all-in figure on display-only event pages and related cards", () => {
    const page = displayEventFromSeed("highlife-sundays-live", NOW);
    expect(page?.listPricePesewas).toBe(10964);
    const related = selectRelated(
      { slug: "example-listening", hostName: "Accra Collective" },
      loadExampleEvents(NOW),
      NOW,
    );
    const highlife = [...related.host, ...related.like].find((card) => card.href === "/e/highlife-sundays-live");
    expect(highlife?.pesewas).toBe(10964);
  });
});
