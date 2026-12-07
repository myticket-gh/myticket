import type { Metadata } from "next";
import Link from "next/link";

import { formatCedis } from "@/lib/fees/quote";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  referrer: "no-referrer",
};

const fieldStyle = {
  width: "100%",
  minHeight: 44,
  boxSizing: "border-box" as const,
  background: "var(--surface)",
  color: "var(--ink)",
  border: "1px solid var(--field-border)",
  borderRadius: 8,
  padding: 8,
  fontSize: 16,
};

function linkError(code: string): string {
  if (code === "locked") return "This link is locked.";
  if (code === "used") return "This link has already been used.";
  if (code === "expired") return "This link has expired.";
  if (code === "bad_details") return "Check the network, the Mobile Money number, and the account name.";
  if (code === "over_cap" || code === "fees_not_refunded") return "This refund cannot take a new number.";
  return "This link is not valid.";
}

export default async function RefundDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ step?: string; error?: string; done?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  if (query.step !== "details") {
    return (
      <main className="ds-page" style={{ maxWidth: "40rem", width: "100%", paddingTop: 32 }}>
        <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Continue to refund details</h1>
        <p className="muted">
          Open this page yourself. A mail scanner must not use up the link. The next step asks for a Mobile Money number.
        </p>
        <p style={{ marginTop: 24 }}>
          <Link href="?step=details" className="btn btn-primary" style={{ textDecoration: "none" }}>
            Continue
          </Link>
        </p>
      </main>
    );
  }

  if (query.done === "saved") {
    return (
      <main className="ds-page" style={{ maxWidth: "40rem", width: "100%", paddingTop: 32 }}>
        <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Refund details</h1>
        <p role="status">Details saved. The owner still has to approve them. No money has been sent.</p>
      </main>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase.rpc("preview_refund_details", { p_token: token });
  const preview =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as { ok?: boolean; error?: string; amount_pesewas?: number })
      : null;
  if (preview?.ok !== true) {
    return (
      <main className="ds-page" style={{ maxWidth: "40rem", width: "100%", paddingTop: 32 }}>
        <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Refund details</h1>
        <p role="alert">{linkError(preview?.error ?? query.error ?? "not_found")}</p>
      </main>
    );
  }

  const amount = typeof preview.amount_pesewas === "number" ? formatCedis(preview.amount_pesewas) : "";
  return (
    <main className="ds-page" style={{ maxWidth: "40rem", width: "100%", paddingTop: 32 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>New Mobile Money number</h1>
      <p>
        Refund amount {amount}. Fees are not refunded. The name you enter is compared with the name on the order. We do
        not look it up with Paystack.
      </p>
      {query.error ? <p role="alert">{linkError(query.error)}</p> : null}
      <form action="/refund-details/submit" method="post" style={{ display: "grid", gap: 12 }}>
        <input type="hidden" name="token" value={token} />
        <label htmlFor="refund-network">Network</label>
        <select id="refund-network" name="network" required style={fieldStyle}>
          <option value="mtn">MTN</option>
          <option value="telecel">Telecel</option>
          <option value="at">AT</option>
        </select>
        <label htmlFor="refund-phone">MoMo number</label>
        <input id="refund-phone" name="phone" inputMode="tel" autoComplete="tel" required maxLength={20} style={fieldStyle} />
        <label htmlFor="refund-name">Account name</label>
        <input id="refund-name" name="account_name" autoComplete="name" required maxLength={80} style={fieldStyle} />
        <button type="submit" className="btn btn-primary">
          Send details
        </button>
      </form>
    </main>
  );
}
