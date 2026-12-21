export const ADMIN_FRAME_IDS = [
  "ad1",
  "ad1-dt",
  "ad3",
  "ad3-dt",
  "ad4",
  "ad4-dt",
  "ad5f",
  "ad5f-dt",
  "ad7w",
  "ad7w-dt",
  "ad9",
  "ad9-dt",
  "ad10",
  "ad10-dt",
  "ad11",
  "ad11-dt",
  "ad12",
  "ad12-dt",
  "ad13",
  "ad13-dt",
  "ad15",
  "ad15-dt",
] as const;

export type AdminFrameId = (typeof ADMIN_FRAME_IDS)[number];

export type AdminScreen =
  | "sign-in"
  | "verifications"
  | "verification"
  | "flagged"
  | "refunds"
  | "featured"
  | "users"
  | "audit"
  | "staff"
  | "featured-review"
  | "debts";

export function isAdminFrame(id: string): id is AdminFrameId {
  return (ADMIN_FRAME_IDS as readonly string[]).includes(id);
}

export function adminScreenFromFrame(id: AdminFrameId): AdminScreen {
  const base = id.replace(/-dt$/, "");
  switch (base) {
    case "ad1":
      return "sign-in";
    case "ad3":
      return "verifications";
    case "ad4":
      return "verification";
    case "ad5f":
      return "flagged";
    case "ad7w":
      return "refunds";
    case "ad9":
      return "featured";
    case "ad10":
      return "users";
    case "ad11":
      return "audit";
    case "ad12":
      return "staff";
    case "ad13":
      return "featured-review";
    case "ad15":
      return "debts";
    default:
      return "sign-in";
  }
}

export function adminDesktopFrame(id: AdminFrameId): boolean {
  return id.endsWith("-dt");
}

export const ADMIN_NAV = [
  { href: "/admin", label: "Today", screen: "today" },
  { href: "/admin/verifications", label: "Organisers", screen: "verifications" },
  { href: "/admin/reports", label: "Reports", screen: "reports" },
  { href: "/admin/payouts", label: "Payouts", screen: "payouts" },
  { href: "/admin/featured", label: "Featured", screen: "featured" },
  { href: "/admin/users", label: "Users", screen: "users" },
  { href: "/admin/audit-log", label: "Audit log", screen: "audit" },
] as const;

export function previewHref(screen: AdminScreen): string {
  switch (screen) {
    case "sign-in":
      return "/preview/g1/ad1";
    case "verifications":
      return "/preview/g1/ad3";
    case "verification":
      return "/preview/g1/ad4";
    case "flagged":
      return "/preview/g1/ad5f";
    case "refunds":
      return "/preview/g1/ad7w";
    case "featured":
      return "/preview/g1/ad9";
    case "users":
      return "/preview/g1/ad10";
    case "audit":
      return "/preview/g1/ad11";
    case "staff":
      return "/preview/g1/ad12";
    case "featured-review":
      return "/preview/g1/ad13";
    case "debts":
      return "/preview/g1/ad15";
    default: {
      const exhaustive: never = screen;
      return exhaustive;
    }
  }
}

export function liveHref(screen: AdminScreen): string {
  switch (screen) {
    case "sign-in":
      return "/admin/sign-in";
    case "verifications":
      return "/admin/verifications";
    case "verification":
      return "/admin/verifications/org-1";
    case "flagged":
      return "/admin/flagged-events";
    case "refunds":
      return "/admin/refund-stops";
    case "featured":
      return "/admin/featured";
    case "users":
      return "/admin/users";
    case "audit":
      return "/admin/audit-log";
    case "staff":
      return "/admin/staff";
    case "featured-review":
      return "/admin/featured/review";
    case "debts":
      return "/admin/debts";
    default: {
      const exhaustive: never = screen;
      return exhaustive;
    }
  }
}

export const SAMPLE_VERIFICATIONS = [
  {
    id: "org-1",
    title: "Kwesi Asante · Kasa Collective",
    detail: "Ghana Card + MoMo · sent 2 h ago",
    status: "Waiting",
    tone: "wait" as const,
  },
  {
    id: "org-2",
    title: "Akosua Frimpong",
    detail: "Name mismatch flagged",
    status: "Check",
    tone: "check" as const,
  },
  {
    id: "org-3",
    title: "Grace Church Tema",
    detail: "Ghana Card + MoMo · sent 5 h ago",
    status: "Waiting",
    tone: "wait" as const,
  },
  {
    id: "org-4",
    title: "Laugh Out Loud Ltd",
    detail: "Ghana Card + MoMo · sent 1 d ago",
    status: "Waiting",
    tone: "wait" as const,
  },
];

export const SAMPLE_AUDIT = [
  { title: "Approved Kasa Collective", detail: "by Outer Space (owner) · 10:14 AM", tag: "verify" },
  { title: "Raised limit to GH¢ 10,000.00", detail: "Kasa Collective · by Outer Space · 10:20 AM", tag: "limit" },
  { title: "Froze Detty Night Mega Jam", detail: "by Outer Space (owner) · 9:02 AM", tag: "event" },
  { title: "Opened user record", detail: "Ama Mensah · by Outer Space · 8:55 AM", tag: "privacy" },
  { title: "Released GH¢ 250.00 hold", detail: "Kasa Collective · by Outer Space · yesterday", tag: "payout" },
];

export const FEATURED_CHECKS = [
  { ok: true, label: "Organiser verified, no flags" },
  { ok: true, label: "Event public and on sale for the slot dates" },
  { ok: true, label: "Text check" },
  { ok: false, label: "Poster check: flagged for a review" },
  { ok: true, label: "No outside phone numbers or payment links" },
  { ok: true, label: "Not on the famous-names list" },
  { ok: true, label: "Price within GH¢ 5.00 to 5,000" },
  { ok: true, label: "Slot still free at payment" },
];
