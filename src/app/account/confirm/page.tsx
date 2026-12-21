import { ConfirmFlow } from "@/components/account/security/LiveFlows";
import type { StepAction } from "@/lib/account/security-actions";
import "@/styles/account-security.css";

export const dynamic = "force-dynamic";

const ACTIONS = ["change_email", "add_passkey", "set_password", "remove_sign_in", "delete_account"] as const;

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  const { action } = await searchParams;
  const step: StepAction = (ACTIONS as readonly string[]).includes(action ?? "") ? (action as StepAction) : "set_password";
  return <ConfirmFlow action={step} />;
}
