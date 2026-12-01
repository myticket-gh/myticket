import { describe, expect, it } from "vitest";
import { shouldCaptureAnalytics } from "@/lib/analytics/consent";

describe("shouldCaptureAnalytics", () => {
  it("does not capture when consent declined", () => {
    expect(shouldCaptureAnalytics("declined")).toBe(false);
  });

  it("captures when consent granted", () => {
    expect(shouldCaptureAnalytics("granted")).toBe(true);
  });

  it("does not capture when consent unknown", () => {
    expect(shouldCaptureAnalytics("unknown")).toBe(false);
  });
});