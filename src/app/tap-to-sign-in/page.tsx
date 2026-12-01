import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  referrer: "no-referrer",
};

export default function TapToSignInPage() {
  return (
    <main className="ds-page" style={{ paddingTop: 32 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Tap to sign in</h1>
      <p className="muted">
        Magic links open here first so your sign-in token is not sent to analytics or other sites.
      </p>
      <p style={{ marginTop: 24 }}>
        <Link href="/auth/callback" className="btn btn-primary" style={{ textDecoration: "none" }}>
          Continue sign-in
        </Link>
      </p>
    </main>
  );
}