import { describe, expect, it } from "vitest";

import { venueCityLine } from "@/lib/discover/venue-line";

describe("venueCityLine", () => {
  it("does not repeat the city when the venue already ends with it", () => {
    expect(venueCityLine("Osu, Accra", "Accra")).toBe("Osu, Accra");
    expect(venueCityLine("Labadi Beach, Accra", "Accra")).toBe("Labadi Beach, Accra");
    expect(venueCityLine("Accra", "Accra")).toBe("Accra");
  });

  it("appends the city when the venue does not already name it", () => {
    expect(venueCityLine("Alliance Française, Airport Residential", "Accra")).toBe(
      "Alliance Française, Airport Residential · Accra",
    );
    expect(venueCityLine("Impact Hub, Osu", "Accra")).toBe("Impact Hub, Osu · Accra");
  });
});
