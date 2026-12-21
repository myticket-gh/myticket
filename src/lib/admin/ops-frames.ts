export const ADMIN_OPS_FRAME_IDS = [
  "ad1b",
  "ad1b-dt",
  "ad1c",
  "ad1c-dt",
  "ad2",
  "ad2-dt",
  "ad5",
  "ad5-dt",
  "ad6",
  "ad6-dt",
  "ad7",
  "ad7-dt",
  "ad8",
  "ad8-dt",
  "ad14",
  "ad14-dt",
] as const;

export type AdminOpsFrameId = (typeof ADMIN_OPS_FRAME_IDS)[number];

export type AdminOpsScreen =
  | "mfa-passkey"
  | "mfa-backup"
  | "today"
  | "reports"
  | "payouts"
  | "refunds"
  | "limits"
  | "rules";

export function isAdminOpsFrame(id: string): id is AdminOpsFrameId {
  return (ADMIN_OPS_FRAME_IDS as readonly string[]).includes(id);
}

export function adminOpsScreenFromFrame(id: AdminOpsFrameId): AdminOpsScreen {
  switch (id) {
    case "ad1b":
    case "ad1b-dt":
      return "mfa-passkey";
    case "ad1c":
    case "ad1c-dt":
      return "mfa-backup";
    case "ad2":
    case "ad2-dt":
      return "today";
    case "ad5":
    case "ad5-dt":
      return "reports";
    case "ad6":
    case "ad6-dt":
      return "payouts";
    case "ad7":
    case "ad7-dt":
      return "refunds";
    case "ad8":
    case "ad8-dt":
      return "limits";
    case "ad14":
    case "ad14-dt":
      return "rules";
    default: {
      const exhaustive: never = id;
      return exhaustive;
    }
  }
}

export function adminOpsPreviewHref(screen: AdminOpsScreen): string {
  switch (screen) {
    case "mfa-passkey":
      return "/preview/g1/ad1b";
    case "mfa-backup":
      return "/preview/g1/ad1c";
    case "today":
      return "/preview/g1/ad2";
    case "reports":
      return "/preview/g1/ad5";
    case "payouts":
      return "/preview/g1/ad6";
    case "refunds":
      return "/preview/g1/ad7";
    case "limits":
      return "/preview/g1/ad8";
    case "rules":
      return "/preview/g1/ad14";
    default: {
      const exhaustive: never = screen;
      return exhaustive;
    }
  }
}

export function adminOpsLiveHref(screen: AdminOpsScreen): string {
  switch (screen) {
    case "mfa-passkey":
      return "/admin/mfa/verify";
    case "mfa-backup":
      return "/admin/mfa/verify?backup=1";
    case "today":
      return "/admin";
    case "reports":
      return "/admin/reports";
    case "payouts":
      return "/admin/payouts";
    case "refunds":
      return "/admin/refunds";
    case "limits":
      return "/admin/limits";
    case "rules":
      return "/admin/rules";
    default: {
      const exhaustive: never = screen;
      return exhaustive;
    }
  }
}

export const ADMIN_OPS_NAV = [
  { href: "/admin", preview: "/preview/g1/ad2", label: "Today", screen: "today" },
  { href: "/admin/verifications", preview: "/preview/g1/ad3", label: "Organisers", screen: "organisers" },
  { href: "/admin/reports", preview: "/preview/g1/ad5", label: "Reports", screen: "reports" },
  { href: "/admin/payouts", preview: "/preview/g1/ad6", label: "Payouts", screen: "payouts" },
  { href: "/admin/featured", preview: "/preview/g1/ad9", label: "Featured", screen: "featured" },
  { href: "/admin/users", preview: "/preview/g1/ad10", label: "Users", screen: "users" },
  { href: "/admin/audit-log", preview: "/preview/g1/ad11", label: "Audit log", screen: "audit" },
] as const;
