import { ChangedNote } from "@/components/account/security/LiveFlows";
import "@/styles/account-security.css";

export const dynamic = "force-dynamic";

export default function EmailDonePage() {
  return <ChangedNote kind="email" />;
}
