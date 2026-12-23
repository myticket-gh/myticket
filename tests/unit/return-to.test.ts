import { describe, expect, it } from "vitest";

import { readReturnTo, signInHref } from "@/lib/auth/return-to";

describe("return URL query param", () => {
  it("prefers returnTo and falls back to next", () => {
    expect(readReturnTo(new URLSearchParams("returnTo=/organizer"))).toBe("/organizer");
    expect(readReturnTo(new URLSearchParams("next=/tickets"))).toBe("/tickets");
    expect(readReturnTo(new URLSearchParams("returnTo=/account/saved&next=/organizer"))).toBe("/account/saved");
    expect(readReturnTo(new URLSearchParams())).toBe("/");
  });

  it("rejects open redirects", () => {
    expect(readReturnTo(new URLSearchParams("returnTo=https://evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("next=//evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/\\evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/\\\\evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/\tevil"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/.//evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/..//evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/%2e%2e//evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/foo/..//evil.example"))).toBe("/");
    expect(readReturnTo(new URLSearchParams("returnTo=/organizer"))).toBe("/organizer");
    expect(readReturnTo(new URLSearchParams("returnTo=/account/saved"))).toBe("/account/saved");
  });

  it("builds sign-in links with returnTo", () => {
    expect(signInHref("/organizer")).toBe("/auth/sign-in?returnTo=%2Forganizer");
    expect(signInHref("/account/saved")).toBe("/auth/sign-in?returnTo=%2Faccount%2Fsaved");
  });
});
