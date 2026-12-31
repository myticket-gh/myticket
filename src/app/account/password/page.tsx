import { PasswordFlow } from "@/components/account/security/LiveFlows";
import { accountWhoami } from "@/lib/account/security-actions";
import "@/styles/account-security.css";

export const dynamic = "force-dynamic";

export default async function PasswordPage() {
  const initialWho = await accountWhoami();
  return <PasswordFlow initialWho={initialWho} />;
}
