export type ConsentState = "unknown" | "declined" | "granted";

export function shouldCaptureAnalytics(consent: ConsentState): boolean {
  return consent === "granted";
}