import { describe, expect, it } from "vitest";

import { formatGhanaPhone, formatNationalPhone, ghanaMobile, profileGreeting } from "@/lib/auth/profile";

describe("sign-up phone", () => {
  it("groups a Ghana mobile the way the frames draw it", () => {
    expect(formatNationalPhone("+233244123456")).toBe("24 412 3456");
    expect(formatNationalPhone("0244123456")).toBe("24 412 3456");
    expect(formatGhanaPhone("244123456")).toBe("+233 24 412 3456");
    expect(ghanaMobile("24 412 3456")).toBe("+233244123456");
  });

  it("rejects an empty phone and a non-mobile prefix", () => {
    expect(ghanaMobile("")).toBeNull();
    expect(ghanaMobile("30 412 3456")).toBeNull();
    expect(ghanaMobile("24 412")).toBeNull();
  });

  it("greets with the first name, and without one when the name is empty", () => {
    expect(profileGreeting("Ama Mensah")).toBe("Almost there, Ama");
    expect(profileGreeting("  ")).toBe("Almost there");
  });
});
