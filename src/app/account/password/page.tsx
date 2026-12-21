import { PasswordFlow } from "@/components/account/security/LiveFlows";
import "@/styles/account-security.css";

export const dynamic = "force-dynamic";

export default function PasswordPage() {
  return <PasswordFlow />;
}
