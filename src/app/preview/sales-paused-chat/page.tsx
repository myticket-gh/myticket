import { notFound } from "next/navigation";

import { isLocalPreview } from "@/lib/checkout/memory";
import { SALES_PAUSED_TEXT } from "@/lib/whatsapp/turn";

export const dynamic = "force-dynamic";

export default function SalesPausedChatPage() {
  if (!isLocalPreview()) notFound();
  return (
    <main className="screen">
      <h1>WhatsApp</h1>
      <p className="meta">Official business account</p>
      <p className="limit-card">{SALES_PAUSED_TEXT}</p>
    </main>
  );
}
