import Link from "next/link";

export default function MoreSignInOptionsPage() {
  return (
    <main className="ds-page" style={{ paddingTop: 24 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>More options</h1>
      <p className="muted">Passkey and password stay secondary (Slice 0 stubs).</p>
      <ul style={{ lineHeight: 2, marginTop: 16 }}>
        <li>Use a passkey — coming in Slice 1</li>
        <li>Password sign-in — coming in Slice 1</li>
      </ul>
      <Link href="/auth/sign-in" className="link">
        Back
      </Link>
    </main>
  );
}