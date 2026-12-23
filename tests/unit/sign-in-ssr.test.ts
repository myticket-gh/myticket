import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

describe("sign-in SSR", () => {
  it("reads returnTo on the server so the page does not bail out of SSR", () => {
    const page = readFileSync("src/app/auth/sign-in/page.tsx", "utf8");
    const live = readFileSync("src/components/auth/front-door/live.tsx", "utf8");
    expect(page).toContain("searchParams");
    expect(page).toContain("returnTo");
    expect(page).not.toContain("Loading");
    expect(live).toMatch(/export function SignInLive\(\{\s*returnTo/);
    const signInLive = live.slice(live.indexOf("export function SignInLive"), live.indexOf("export function MoreOptionsLive"));
    expect(signInLive).not.toContain("useSearchParams");
  });
});
