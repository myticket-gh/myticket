import type { Metadata } from "next";

import { Confirmation } from "@/components/checkout/Confirmation";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Your ticket",
  robots: { index: false, follow: false },
};

export default async function ConfirmationPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return <Confirmation reference={reference} />;
}
