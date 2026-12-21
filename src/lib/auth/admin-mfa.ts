export const ADMIN_MFA_ENROLL_PATH = "/admin/mfa/enroll";
export const ADMIN_MFA_VERIFY_PATH = "/admin/mfa/verify";
export const ADMIN_SIGN_IN_PATH = "/admin/sign-in";

export function isAdminMfaExemptPath(pathname: string): boolean {
  return (
    pathname === ADMIN_MFA_ENROLL_PATH ||
    pathname === ADMIN_MFA_VERIFY_PATH ||
    pathname === ADMIN_SIGN_IN_PATH ||
    pathname.startsWith(`${ADMIN_MFA_ENROLL_PATH}/`) ||
    pathname.startsWith(`${ADMIN_MFA_VERIFY_PATH}/`)
  );
}

export function adminMfaRedirectPath(verifiedTotpFactorCount: number): string {
  return verifiedTotpFactorCount > 0 ? ADMIN_MFA_VERIFY_PATH : ADMIN_MFA_ENROLL_PATH;
}

export function needsAdminAal2(currentLevel: string | null | undefined): boolean {
  return currentLevel !== "aal2";
}