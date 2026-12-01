import { Suspense } from "react";

import { AdminMfaEnrollClient } from "./admin-mfa-enroll-client";

export default function AdminMfaEnrollPage() {
  return (
    <Suspense
      fallback={
        <main className="ds-page" style={{ paddingTop: 24 }}>
          <p className="muted">Loading…</p>
        </main>
      }
    >
      <AdminMfaEnrollClient />
    </Suspense>
  );
}