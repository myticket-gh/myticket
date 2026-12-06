import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

describe("refund details response headers", () => {
  it("sends Referrer-Policy no-referrer on /refund-details", async () => {
    const rules = await nextConfig.headers?.();
    const match = rules?.find((rule) => rule.source.includes("refund-details"));
    expect(match?.headers).toEqual(
      expect.arrayContaining([{ key: "Referrer-Policy", value: "no-referrer" }]),
    );
  });
});
