import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { posterOrStandIn, STAND_IN_POSTER } from "@/lib/events/load";

describe("poster stand-in", () => {
  it("uses the plain poster when an event has none", () => {
    expect(STAND_IN_POSTER).toBe("/posters/example-poster.svg");
    expect(posterOrStandIn(undefined)).toBe("/posters/example-poster.svg");
    expect(posterOrStandIn(null)).toBe("/posters/example-poster.svg");
    expect(posterOrStandIn("")).toBe("/posters/example-poster.svg");
    expect(posterOrStandIn("/home/posters/p17.jpg")).toBe("/home/posters/p17.jpg");
    expect(posterOrStandIn("/home/posters/p18.jpg")).toBe("/home/posters/p18.jpg");
  });

  it("keeps the listening, highlife, ended, and private artwork on their own rows", () => {
    const actions = readFileSync("src/lib/organizer/actions.ts", "utf8");
    const memory = readFileSync("src/lib/checkout/memory.ts", "utf8");
    const seed = readFileSync("supabase/seed.sql", "utf8");
    expect(actions).toContain("const POSTER = STAND_IN_POSTER");
    expect(actions).not.toContain("p18.jpg");
    expect(memory).toContain('const POSTER = "/posters/example-poster.svg"');
    expect(memory).toContain('posterUrl: "/home/posters/p18.jpg"');
    expect(seed).toContain("/home/posters/p17.jpg");
    expect(seed).toContain("/home/posters/p18.jpg");
    expect(seed).toContain("/home/posters/p11.jpg");
    expect(seed).toContain("/home/posters/p08.jpg");
  });
});
