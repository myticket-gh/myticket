export const REPORT_TYPES = ["scam", "pay_outside", "didnt_happen", "unsafe", "copied", "other"] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export function isReportType(value: string): value is ReportType {
  return (REPORT_TYPES as readonly string[]).includes(value);
}

/** The five reasons drawn on the report page. pay_outside stays on the event form. */
export const REPORT_REASONS = [
  { value: "scam", label: "Looks like a scam" },
  { value: "didnt_happen", label: "Event didn't happen" },
  { value: "unsafe", label: "Unsafe or illegal" },
  { value: "copied", label: "Copied or fake organiser" },
  { value: "other", label: "Something else" },
] as const;
