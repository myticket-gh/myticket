import { Suspense } from "react";

import { SignInClient } from "./sign-in-client";

export default function SignInPage() {
  return (
    <Suspense fallback={<main className="ds-page">Loading…</main>}>
      <SignInClient />
    </Suspense>
  );
}