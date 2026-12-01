import { Suspense } from "react";

import { AdminMfaVerifyClient } from "./admin-mfa-verify-client";

export default function AdminMfaVerifyPage() {
  return (
    <Suspense
      fallback={
        <main className="ds-page" style={{ paddingTop: 24 }}>
          <p className="muted">Loading…</p>
        </main>
      }
    >
      <AdminMfaVerifyClient />
    </Suspense>
  );
}