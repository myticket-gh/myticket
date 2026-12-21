import { Suspense } from "react";

import { SignInLive } from "@/components/auth/front-door/live";

export default function SignInPage() {
  return (
    <Suspense fallback={<main className="af-root">Loading…</main>}>
      <SignInLive />
    </Suspense>
  );
}
