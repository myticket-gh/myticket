import { UndoFlow } from "@/components/account/security/LiveFlows";
import "@/styles/account-security.css";

export const dynamic = "force-dynamic";

export default async function SecurePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <UndoFlow token={token} />;
}
