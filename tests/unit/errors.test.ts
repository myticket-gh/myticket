import { describe, expect, it } from "vitest";
import { getUserMessage, type AppErrorCode } from "@/lib/errors/catalog";

describe("errors catalog", () => {
  const cases: [AppErrorCode, string][] = [
    ["RATE_LIMITED", "Too many tries. Wait a moment, then try again."],
    ["UNAUTHORIZED", "Please sign in to continue."],
    ["NOT_FOUND", "We couldn't find that page."],
    ["INVALID_CODE", "That code isn't right. Try again or send a new one."],
  ];

  it.each(cases)("maps %s to warm copy without HTTP codes", (code, copy) => {
    const msg = getUserMessage(code);
    expect(msg).toBe(copy);
    expect(msg).not.toMatch(/422|401|404|500/);
  });
});