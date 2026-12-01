import { describe, expect, it } from "vitest";

import { canAccessAdmin, parseAdminAllowlistEmails } from "@/lib/auth/admin-access";

describe("admin access (fail closed)", () => {
  it("parses allowlist emails", () => {
    expect(parseAdminAllowlistEmails(" Owner@Example.com , other@test ")).toEqual([
      "owner@example.com",
      "other@test",
    ]);
    expect(parseAdminAllowlistEmails(undefined)).toEqual([]);
  });

  it("denies everyone when env allowlist is empty and not DB admin", () => {
    expect(
      canAccessAdmin({
        userEmail: "owner@example.com",
        allowlistEmails: [],
        isPlatformAdminDb: false,
      }),
    ).toBe(false);
  });

  it("denies non-listed user when env has entries", () => {
    expect(
      canAccessAdmin({
        userEmail: "random@example.com",
        allowlistEmails: ["owner@example.com"],
        isPlatformAdminDb: false,
      }),
    ).toBe(false);
  });

  it("allows listed user when env has entries", () => {
    expect(
      canAccessAdmin({
        userEmail: "owner@example.com",
        allowlistEmails: ["owner@example.com"],
        isPlatformAdminDb: false,
      }),
    ).toBe(true);
  });

  it("allows DB platform admin even when env is empty", () => {
    expect(
      canAccessAdmin({
        userEmail: "owner@example.com",
        allowlistEmails: [],
        isPlatformAdminDb: true,
      }),
    ).toBe(true);
  });

  it("denies unauthenticated access", () => {
    expect(
      canAccessAdmin({
        userEmail: null,
        allowlistEmails: ["owner@example.com"],
        isPlatformAdminDb: false,
      }),
    ).toBe(false);
  });
});