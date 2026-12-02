import { LiveDoor } from "@/components/scanner/LiveDoor";

export const metadata = { robots: { index: false, follow: false } };

export default async function GateTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <LiveDoor token={token} />;
}
