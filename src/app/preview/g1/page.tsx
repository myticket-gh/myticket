import type { Metadata } from "next";

import { SiteLink } from "@/components/shell/SiteLink";
import { CHECKOUT_PREVIEW_IDS, checkoutPreviewLabel } from "@/lib/checkout/pay-ui";
import { G1_STATES } from "@/lib/events/preview";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Event page states",
  robots: { index: false, follow: false },
};

export default function EventPreviewIndex() {
  return (
    <div className="hm-root">
      <main className="screen ev-page">
        <h1>Event page</h1>
        <ul className="ev-stack">
          {G1_STATES.map(([id, label]) => (
            <li key={id}>
              <SiteLink href={`/preview/g1/${id}`}>{label}</SiteLink>
            </li>
          ))}
          {CHECKOUT_PREVIEW_IDS.map((id) => (
            <li key={id}>
              <SiteLink href={`/preview/g1/${id}`}>{checkoutPreviewLabel(id)}</SiteLink>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
