import "@/styles/gate-wave5d.css";

import { Suspense } from "react";

import { AdminMfaVerifyClient } from "./admin-mfa-verify-client";

export default function AdminMfaVerifyPage() {
  return (
    <Suspense
      fallback={
        <main className="ds-page" style={{ paddingTop: 24 }} role="status" aria-live="polite" aria-busy="true">
          <span className="w5d-sr">Loading admin security check</span>
          <div className="w5d-skel-stack" aria-hidden="true">
            <div className="w5d-skel" style={{ minHeight: 32, width: "60%" }} />
            <div className="w5d-skel" style={{ minHeight: 180 }} />
            <div className="w5d-skel" style={{ minHeight: 52 }} />
          </div>
        </main>
      }
    >
      <AdminMfaVerifyClient />
    </Suspense>
  );
}