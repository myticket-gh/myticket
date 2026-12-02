import type { Metadata } from "next";

import { FindForm } from "@/components/ticket/FindForm";

export const metadata: Metadata = {
  title: "Find my tickets",
  description: "Get a one-time code by WhatsApp or email to open your tickets.",
};

export default function FindPage() {
  return (
    <main className="screen">
      <h1>Find my tickets</h1>
      <p>We will send a 6-digit code by WhatsApp or email. There is no text message.</p>
      <FindForm />
    </main>
  );
}
