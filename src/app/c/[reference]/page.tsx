import { Confirmation } from "@/components/checkout/Confirmation";

export default async function ConfirmationPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return <Confirmation reference={reference} />;
}
