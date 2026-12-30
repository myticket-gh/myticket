import { DeleteFlow } from "@/components/account/security/LiveFlows";
import { accountWhoami } from "@/lib/account/security-actions";
import "@/styles/account-security.css";

export const dynamic = "force-dynamic";

export default async function DeletePage() {
  const initialWho = await accountWhoami();
  return <DeleteFlow initialWho={initialWho} />;
}
