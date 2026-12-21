import { appEnvironment } from "@/lib/runtime-env";

/** Staging-only. Off unless set. Ignored in production even if the variable is present. */
export function transferTestCodesEnabled(): boolean {
  if (appEnvironment() === "production") return false;
  const raw = process.env.MYTICKET_TRANSFER_TEST_CODES?.trim().toLowerCase() ?? "";
  return raw === "1" || raw === "true" || raw === "on";
}
